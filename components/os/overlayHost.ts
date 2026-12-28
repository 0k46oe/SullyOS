import {useLayoutEffect,useState} from 'react';
import {openModals} from '../../utils/elementPickSession';
const HOST_STYLE='all:initial!important;position:fixed!important;inset:0!important;display:block!important;pointer-events:none!important;z-index:2147483647!important;';
export function useOverlayHost(role:'dialog'|'region',label:string){
 const [host,setHost]=useState<HTMLDivElement|null>(null);
 useLayoutEffect(()=>{
  const element=document.createElement('div');element.style.cssText=HOST_STYLE;element.setAttribute('role',role);element.setAttribute('aria-label',label);
  const popover=typeof element.showPopover==='function';if(popover)element.setAttribute('popover','manual');element.attachShadow({mode:'open'});
  const swallow=(event:Event)=>event.stopPropagation();['pointerdown','pointerup','mousedown','mouseup','click','touchstart','touchmove','touchend','keydown','keyup','wheel'].forEach(kind=>element.addEventListener(kind,swallow));
  let order:HTMLDialogElement[]=[];
  const place=()=>{const opened=openModals();order=[...order.filter(dialog=>opened.includes(dialog)),...opened.filter(dialog=>!order.includes(dialog))];const parent=order[order.length-1]??document.documentElement;if(element.parentNode!==parent)parent.append(element);if(popover&&!element.matches(':popover-open'))element.showPopover();};
  place();const observer=new MutationObserver(place);observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
  setHost(element);return()=>{observer.disconnect();element.remove();['pointerdown','pointerup','mousedown','mouseup','click','touchstart','touchmove','touchend','keydown','keyup','wheel'].forEach(kind=>element.removeEventListener(kind,swallow));};
 },[role,label]);
 return host;
}
export const OVERLAY_BAR_STYLE=`
 *{box-sizing:border-box}.bar,.panel{position:absolute;pointer-events:auto;background:#fff;color:#1e293b;border:1px solid #e2e8f0;border-radius:16px;box-shadow:0 6px 24px #0f172a33;font:14px/1.45 system-ui,sans-serif;color-scheme:light;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
 .bar{display:flex;align-items:center;padding:4px;width:max-content}.bar.home{left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 96px)}
 button{font:inherit;font-weight:600;min-height:44px;min-width:44px;padding:0 14px;border:0;border-radius:12px;background:#f1f5f9;color:#475569;touch-action:manipulation;cursor:pointer}
 button:disabled{opacity:.4;cursor:default}button:focus-visible{outline:2px solid #626e53;outline-offset:1px}.primary{background:#6c7a5c;color:#fff}.plain{background:transparent}
`;
