import {describeChatClass} from './chatWhitebox';
import {compactCssImages} from './cssImagePlaceholders';

export interface PickCandidate {selector:string;label:string}
export interface PickScope {name:string;test:(selector:string)=>boolean}
export interface PickResult {
  element:Element|null; className:string; title:string;
  candidates:PickCandidate[]; notices:string[];
}
const named=(element:Element|null,scope:PickScope):{element:Element;name:string;label:string}|null=>{
  while(element){
    const rank=(name:string)=>/-(?:group-first|group-last|tail-visible|tail-hidden|module)$/.test(name)?0:/^sully-chat-card(?:-|$)/.test(name)?1:2;
    const found=[...element.classList].map(name=>({name,label:describeChatClass(name)}))
      .filter((item):item is {name:string;label:string}=>!!item.label&&scope.test(`.${item.name}`))
      .sort((a,b)=>rank(b.name)-rank(a.name)||b.name.split('-').length-a.name.split('-').length)[0];
    if(found)return {element,name:found.name,label:found.label};
    element=element.parentElement??((element.getRootNode() as Partial<ShadowRoot>).host as Element|null)??null;
  }
  return null;
};
const parentOf=(element:Element):Element|null=>element.parentElement??((element.getRootNode() as Partial<ShadowRoot>).host as Element|null)??null;
export const pickUp=(element:Element)=>named(parentOf(element),{name:'白框',test:()=>true})?.element??null;
export function pickDown(element:Element,tapped:Element,point:{x:number;y:number}):Element|null{
  const nodes=[...element.querySelectorAll('[class]')].filter(node=>[...node.classList].some(name=>!!describeChatClass(name))&&pickUp(node)===element);
  return nodes.find(node=>node.contains(tapped))??nodes.find(node=>{const r=node.getBoundingClientRect();return point.x>=r.left&&point.x<=r.right&&point.y>=r.top&&point.y<=r.bottom;})??nodes[0]??null;
}
export function pickUnder(tapped:Element,point:{x:number;y:number}):Element|null{
 if(!TAP_THROUGH_NAMES.some(name=>tapped.classList.contains(name)))return null;
 const parent=pickUp(tapped);
 const root=tapped.getRootNode() as Partial<Document>;
 for(const node of root.elementsFromPoint?.(point.x,point.y)??[]){
  const found=named(node,{name:'白框',test:()=>true});
  if(found&&!found.element.contains(tapped)&&pickUp(found.element)===parent)return found.element;
 }
 return null;
}
export const TAP_THROUGH_NAMES=['sully-chat-avatar-frame','sully-chat-timestamp-slot','sully-chat-avatar-timestamp','sully-emoji-thumb','sully-chat-card-badge','sully-chat-token','sully-chat-task-badge','sully-toast','sully-pill'];
export const tapThroughNames=(scope:PickScope)=>TAP_THROUGH_NAMES.filter(name=>scope.test(`.${name}`));
export function resolvePick(tapped:Element,scope:PickScope,point?:{x:number;y:number}):PickResult{
  const notices:string[]=[];
  if(tapped.tagName==='CANVAS')notices.push('画布中的内容无法选择');
  const found=named(tapped,scope);
  if(!found)return {element:null,className:'',title:'',candidates:[],notices:[...notices,'此处暂无可用于美化的名称']};
  const {element,name,label}=found;
  if(element!==tapped&&!tapped.closest('svg'))notices.push(`此元素没有独立名称，已选中所在的「${label}」`);
  const candidates:PickCandidate[]=[{selector:`.${name}`,label:`所有${label}`}];
  const side=element.closest('.sully-chat-message-user,.sully-chat-message-ai');
  if(side){
    const who=side.classList.contains('sully-chat-message-user')?'用户':'角色';
    candidates.push({selector:`.${side.classList.contains('sully-chat-message-user')?'sully-chat-message-user':'sully-chat-message-ai'} .${name}`,label:`仅${who}消息中的${label}`});
  }
  const card=element.closest('[data-card-kind]');
  const kind=card?.getAttribute('data-card-kind');
  if(card&&kind)candidates.push({selector:`.sully-chat-root [data-card-kind="${kind}"] .${name}`,label:`仅此类卡片中的${label}`});
  const allowed=candidates.filter(item=>scope.test(item.selector)).slice(0,3);
  if(!allowed.length)notices.push(`此元素不在${scope.name}样式的可用范围内`);
  const style=(element as HTMLElement).style;
  if(style&&(style.color||style.background||style.backgroundColor||style.backgroundImage))notices.push('此元素带有内联颜色或背景，覆盖时可能需要 !important');
  return {element,className:name,title:label,candidates:allowed,notices};
}
const MAX_HTML=20000,MAX_TEXT=40;
const stripUrl=(url:string)=>/^(?:data|blobref):/i.test(url)?url:url.replace(/[?#].*$/s,'');
export function compactElementHtml(element:Element):string{
  const copy=element.cloneNode(true) as Element;
  copy.querySelectorAll('style,script').forEach(node=>node.remove());
  copy.querySelectorAll('svg').forEach(node=>node.replaceChildren());
  for(const node of [copy,...copy.querySelectorAll('*')])for(const {name,value} of [...node.attributes]){
    if(name==='srcdoc')node.removeAttribute(name);
    else if(/^(?:href|src|srcset|poster|action|data|xlink:href)$/.test(name))node.setAttribute(name,name==='srcset'?'…':stripUrl(value));
    else if(name==='style')node.setAttribute(name,value.replace(/url\((["']?)(.*?)\1\)/gi,(_,quote,url)=>`url(${quote}${stripUrl(url)}${quote})`));
    else if(name!=='class'&&value.length>MAX_TEXT)node.setAttribute(name,`${value.slice(0,MAX_TEXT)}…`);
  }
  const walker=document.createTreeWalker(copy,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){const value=walker.currentNode.nodeValue||'';if(value.length>MAX_TEXT)walker.currentNode.nodeValue=`${value.slice(0,MAX_TEXT)}…`;}
  const html=compactCssImages(copy.outerHTML).text.replace(/data:[\w.+/-]+;base64,[a-z\d+/=]{64,}/gi,'data:…');
  return html.length>MAX_HTML?`${html.slice(0,MAX_HTML)}\n<!-- 其余结构已省略 -->`:html;
}
export function pickForAi({element,title,candidates,notices}:PickResult,scope:PickScope):string{
  return [`我正在为 SullyOS 编写${scope.name}样式，需要修改的元素：${title}`,
    `可用选择器：\n${candidates.map(item=>`- ${item.label}：${item.selector}`).join('\n')}`,
    ...(notices.length?[`说明：${notices.join('；')}`]:[]),
    `当前 HTML 结构（长文字和图片已折叠）：\n\`\`\`html\n${element?compactElementHtml(element):''}\n\`\`\``,
    '请使用以上选择器编写 CSS，不要依赖 Tailwind 工具类或 nth-child。'].join('\n\n');
}
