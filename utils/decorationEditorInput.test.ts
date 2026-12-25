// @vitest-environment jsdom
import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach, expect, it, vi} from 'vitest';
import {useDecorationEditorViewport} from '../hooks/useDecorationEditorViewport';
import {usePreviewDraft} from '../hooks/usePreviewDraft';
import CssCodeEditor from '../components/chat/CssCodeEditor';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();});

it('follows keyboard height and panning and scrolls the focused extra CSS field', async () => {
 const viewport=Object.assign(new EventTarget(),{scale:1,offsetTop:0,height:800});
 vi.stubGlobal('visualViewport',viewport);
 function Editor(){const {ref,editingCss}=useDecorationEditorViewport();return React.createElement('div',{ref,'data-editing':editingCss},React.createElement('aside',{className:'decoration-composer-controls'},React.createElement('textarea',{'aria-label':'追加 CSS'})));}
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try {
  await act(async()=>root.render(React.createElement(Editor)));
  const page=host.firstElementChild as HTMLElement,scroll=page.querySelector('aside')!,input=page.querySelector('textarea')!;
  vi.spyOn(scroll,'getBoundingClientRect').mockReturnValue({top:90,bottom:390,height:300} as DOMRect);
  vi.spyOn(input,'getBoundingClientRect').mockReturnValue({top:420,bottom:560,height:140} as DOMRect);
  await act(async()=>{input.focus();viewport.height=340;viewport.offsetTop=50;viewport.dispatchEvent(new Event('resize'));await new Promise(resolve=>requestAnimationFrame(resolve));});
  expect(page.style.height).toBe('340px');expect(page.style.top).toBe('50px');expect(page.dataset.editing).toBe('true');expect(scroll.scrollTop).toBe(178);
  await act(async()=>input.blur());expect(page.dataset.editing).toBe('false');
  viewport.height=800;viewport.offsetTop=0;await act(async()=>viewport.dispatchEvent(new Event('resize')));expect(page.style.height).toBe('800px');
 }finally{act(()=>root.unmount());host.remove();}
});

it('keeps long CSS out of the preview while typing and flushes the latest draft after blur', async()=>{
 vi.useFakeTimers();
 function Preview({value,paused}:{value:string;paused:boolean}){return React.createElement('output',null,usePreviewDraft(value,true,paused));}
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(React.createElement(Preview,{value:'initial',paused:false})));
  await act(async()=>root.render(React.createElement(Preview,{value:'edited first',paused:true})));
  await act(async()=>vi.advanceTimersByTime(2000));expect(host.textContent).toBe('initial');
  await act(async()=>root.render(React.createElement(Preview,{value:'latest',paused:true})));
  await act(async()=>root.render(React.createElement(Preview,{value:'latest',paused:false})));
  await act(async()=>vi.advanceTimersByTime(300));expect(host.textContent).toBe('latest');
 }finally{act(()=>root.unmount());}
});

it('edits embedded image CSS as short text without losing image data',async()=>{
 const css='.sully-chat-root{background:url(data:image/png;base64,'+'A'.repeat(2000000)+');color:red}';
 const change=vi.fn(),host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(React.createElement(CssCodeEditor,{value:css,onChange:change})));
  const input=host.querySelector('textarea')!;expect(input.value.length).toBeLessThan(150);
  await act(async()=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(input,input.value.replace('red','blue'));input.dispatchEvent(new Event('input',{bubbles:true}));});
  expect(change).toHaveBeenCalledWith(css.replace('red','blue'));
 }finally{act(()=>root.unmount());host.remove();}
});

it('opens the requested CSS field only from its search or expand button',async()=>{
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const change=vi.fn(),onExpandedChange=vi.fn();
 const css=`.extra{background:url(data:image/png;base64,${'A'.repeat(2_000_000)});color:red}`;
 try{
  await act(async()=>root.render(React.createElement(React.Fragment,null,
   React.createElement(CssCodeEditor,{value:'.main{color:red}',onChange:change,enableExpand:true,'aria-label':'白框 CSS'}),
   React.createElement(CssCodeEditor,{value:css,onChange:change,enableExpand:true,onExpandedChange,'aria-label':'追加 CSS'}))));
  await act(async()=>host.querySelector('textarea[aria-label="追加 CSS"]')!.focus());
  expect(document.querySelector('dialog')).toBeNull();
  await act(async()=>host.querySelector<HTMLButtonElement>('button[aria-label="搜索追加 CSS"]')!.click());
  const dialog=document.querySelector('dialog')!;
  expect(document.activeElement).toBe(dialog.querySelector('input'));
  const editor=dialog.querySelector('textarea')!;
  expect(editor.value).toContain('.extra');
  expect(editor.value.length).toBeLessThan(150);
  await act(async()=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(editor,editor.value.replace('red','blue'));editor.dispatchEvent(new Event('input',{bubbles:true}));});
  expect(change).toHaveBeenCalledWith(css.replace('red','blue'));
  await act(async()=>dialog.querySelector<HTMLButtonElement>('.css-code-dialog-close')!.click());
  expect(document.querySelector('dialog')).toBeNull();
  expect(onExpandedChange.mock.calls).toEqual([[true],[false]]);
  await act(async()=>host.querySelector<HTMLButtonElement>('button[aria-label="放大编辑白框 CSS"]')!.click());
  expect(document.querySelector('dialog textarea')).toHaveProperty('value','.main{color:red}');
 }finally{act(()=>root.unmount());host.remove();}
});
