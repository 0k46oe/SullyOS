import {trackEvent} from './analytics';
const pickActions={start:'开始选择美化元素',use:'使用所选美化元素',copy:'复制美化元素给 AI',cancel:'取消选择美化元素'} as const;
export function trackElementPick(action:keyof typeof pickActions,editor:string,unnamed=false){
 if(editor!=='whitebox'||!Object.prototype.hasOwnProperty.call(pickActions,action))return;
 trackEvent(pickActions[action],action==='use'||action==='cancel'?{编辑器:'白框',遇到无名称元素:unnamed?'是':'否'}:{编辑器:'白框'});
}
export function trackElementPickFailure(reason:'load'|'deleted'){trackEvent('美化元素选择失败',{原因:reason==='load'?'加载失败':'原聊天已删除'});}
