import React, { useEffect, useRef } from 'react';
import { X, ClipboardText } from '@phosphor-icons/react';
import ApiCallLogModal from '../settings/ApiCallLogModal';
import './NavigationBall.css';

export default function NavigationApiCallLog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => { if (node.open) node.close(); };
  }, []);
  return <dialog ref={dialog} className="navigation-api-dialog navigation-api-log-dialog" aria-labelledby="navigation-api-log-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <header className="navigation-api-header">
      <span className="navigation-api-heading-icon" aria-hidden="true"><ClipboardText size={23} weight="duotone" /></span>
      <div><h2 id="navigation-api-log-title">API 调用记录</h2><p>本地保存的请求与 Token 记录</p></div>
      <button type="button" autoFocus aria-label="关闭 API 调用记录" onClick={onClose} className="navigation-api-close"><X size={18} /></button>
    </header>
    <div className="navigation-api-log-body">
      <ApiCallLogModal isOpen={true} onClose={onClose} embedded />
    </div>
  </dialog>;
}
