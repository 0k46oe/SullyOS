import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
import type {AppID} from '../types';
import {trackElementPick,trackElementPickFailure} from './beautyElementPickAnalytics';

export type PickEditor='whitebox';
export interface PickOrigin {appId:AppID;characterId?:string;groupId?:string;close:()=>void;onError:(message:string)=>void;}
interface PickSession {phase:'picking'|'returning';editor:PickEditor;field:string;expanded:boolean;origin:PickOrigin;drafts:Map<string,unknown>;unnamed?:boolean;selector?:string;}
export const ElementPickOrigin=createContext<PickOrigin|null>(null);
let session:PickSession|null=null;
const captures=new Map<string,()=>unknown>();
const listeners=new Set<()=>void>();
const setSession=(next:PickSession|null)=>{session=next;listeners.forEach(listener=>listener());};
const subscribe=(listener:()=>void)=>{listeners.add(listener);return ()=>listeners.delete(listener);};
export const useElementPickSession=()=>useSyncExternalStore(subscribe,()=>session,()=>null);
export const openModals=()=>[...document.querySelectorAll('dialog')].filter(dialog=>{try{return dialog.matches(':modal');}catch{return dialog.open;}});
export const loadElementPicker=()=>import('../components/os/ElementPicker');
async function startElementPick(origin:PickOrigin,editor:PickEditor,field:string,expanded:boolean,stillOpen:()=>boolean){
 try{await loadElementPicker();}catch(error){console.error('[ElementPick] 拾取器加载失败',error);trackElementPickFailure('load');origin.onError('无法打开元素选择，请检查网络后重试');return;}
 if(session?.phase==='picking'||!stillOpen())return;
 setSession({phase:'picking',editor,field,expanded,origin,drafts:new Map([...captures].map(([key,capture])=>[key,capture()]))});
 trackElementPick('start',editor);origin.close();
}
export function returnFromElementPick(selector?:string){if(session?.phase!=='picking')return;trackElementPick(selector?'use':'cancel',session.editor,session.unnamed);setSession({...session,phase:'returning',selector});}
export const noteUnnamedPick=()=>{if(session)session.unnamed=true;};
export const endElementPick=()=>setSession(null);
const cameFrom=(origin:PickOrigin|null)=>!!session&&!!origin&&session.origin.appId===origin.appId&&session.origin.characterId===origin.characterId&&session.origin.groupId===origin.groupId;
const returningTo=(origin:PickOrigin|null)=>session?.phase==='returning'&&cameFrom(origin);
export function usePickDraft<T>(key:string,capture:()=>T):T|undefined{
 const origin=useContext(ElementPickOrigin);
 const [restored]=useState(()=>returningTo(origin)?session!.drafts.get(key) as T|undefined:undefined);
 const latest=useRef(capture);useLayoutEffect(()=>{latest.current=capture;});
 const active=!!origin;
 useLayoutEffect(()=>{if(!active)return;const run=()=>latest.current();captures.set(key,run);return()=>{if(captures.get(key)===run)captures.delete(key);};},[key,active]);
 return restored;
}
export function usePickReopen(appId:AppID,ready:(origin:PickOrigin)=>boolean,reopen:(origin:PickOrigin)=>void){
 const current=useElementPickSession();
 const due=current?.phase==='returning'&&current.origin.appId===appId&&ready(current.origin)?current:null;
 const latest=useRef(reopen);useLayoutEffect(()=>{latest.current=reopen;});
 const [round,setRound]=useState(0);
 useEffect(()=>{if(!due||session!==due)return;latest.current(due.origin);setRound(value=>value+1);},[due]);
 return round;
}
export const appendCssRule=(css:string,selector:string)=>`${css.trimEnd()}${css.trim()?'\n\n':''}${selector} {\n  \n}`;
export const lastRuleCaret=(text:string)=>Math.max(0,text.length-2);
export function focusLastRule(textarea:HTMLTextAreaElement){const caret=lastRuleCaret(textarea.value);textarea.focus({preventScroll:true});textarea.setSelectionRange(caret,caret);textarea.scrollTop=textarea.scrollHeight;}
const reveal=(target:HTMLElement|null)=>{requestAnimationFrame(()=>target?.scrollIntoView?.({block:'center'}));};
export function useElementPick({editor,field,value,onChange,textarea,expand}:{editor?:PickEditor;field:string;value:string;onChange:(css:string)=>void;textarea:{readonly current:HTMLTextAreaElement|null};expand:(inserted:boolean)=>void;}){
 const origin=useContext(ElementPickOrigin);const picking=useElementPickSession()?.phase==='picking';const [loading,setLoading]=useState(false);
 const mounted=useRef(false),reopenedWhilePicking=useRef(false);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const insertedInto=useRef<string|null>(null);
 useEffect(()=>{
  if(!editor||reopenedWhilePicking.current||!cameFrom(origin)||session!.editor!==editor||session!.field!==field)return;
  if(session!.phase==='picking'){reopenedWhilePicking.current=true;returnFromElementPick();return;}
  const {selector,expanded}=session!;endElementPick();if(selector)onChange(appendCssRule(value,selector));
  if(expanded)expand(!!selector);else if(selector)insertedInto.current=value;else reveal(textarea.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 useEffect(()=>{if(insertedInto.current===null||insertedInto.current===value)return;insertedInto.current=null;if(textarea.current)focusLastRule(textarea.current);reveal(textarea.current);},[value,textarea]);
 if(!editor||!origin||picking)return;
 return {loading,start:(expanded:boolean)=>{setLoading(true);void startElementPick(origin,editor,field,expanded,()=>mounted.current).finally(()=>setLoading(false));}};
}
