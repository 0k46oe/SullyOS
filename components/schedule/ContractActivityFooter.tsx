import React, { createContext, useContext, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { PencilLine } from '@phosphor-icons/react';
import { getContractActivities, subscribeContractActivity } from '../../utils/contractActivity';
import './ContractActivityFooter.css';

const HasFooter = createContext(false);

/** Keep feedback visible after leaving the initiating app. Standalone surfaces can mount the same outlet. */
export function ContractActivityProvider({ children }: { children: React.ReactNode }) {
    return <><ContractActivityFooter /><HasFooter.Provider value>{children}</HasFooter.Provider></>;
}

export default function ContractActivityFooter() {
    const parentHandles = useContext(HasFooter);
    return parentHandles ? null : <ActivityOutlet />;
}

function ActivityOutlet() {
    const labels = useSyncExternalStore(subscribeContractActivity, getContractActivities, getContractActivities);
    if (!labels.length) return null;
    const visible = new Set<string>(labels);
    return createPortal(<div className="sully-contract-activity" role="status" aria-live="polite" aria-atomic="true">
        <PencilLine className="sully-contract-activity-pen" size={14} aria-hidden="true" />
        <div>{Array.from(visible).map(label => <div key={label}>{label}</div>)}</div>
    </div>, document.body);
}
