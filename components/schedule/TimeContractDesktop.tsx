import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppID, type Anniversary, type CharacterProfile, type Task } from '../../types';
import { DB } from '../../utils/db';
import { useLocalDateKey } from '../../hooks/useLocalDateKey';
import { appShortcutLaunch } from '../../utils/appShortcutLaunch';
import { featuredAnniversary, PERSONAL_TODO_ENTRY, resolveTimeContractTheme } from '../../utils/timeContract';
import { useOS } from '../../context/OSContext';
import TimeContractCalendar from './TimeContractCalendar';
import ContractDesktopCard from './ContractDesktopCard';

interface Props {
    contentColor: string;
    openApp: (id: AppID) => void;
    characters: CharacterProfile[];
    acnh: boolean;
    paper: boolean;
    dark: boolean;
    load: boolean;
    anniversaryVisible?: boolean;
    onFeaturedAnniversaryChange?: (available: boolean) => void;
    anniversaryHost?: HTMLDivElement | null;
    anniversaryLayer?: React.ReactNode;
    editing?: boolean;
}

export default React.memo(function TimeContractDesktop({ contentColor, openApp, characters, acnh, paper, dark, load, anniversaryVisible, onFeaturedAnniversaryChange, anniversaryHost, anniversaryLayer, editing }: Props) {
    const today = useLocalDateKey();
    const { theme } = useOS();
    const [records, setRecords] = useState<{ anniversaries: Anniversary[]; tasks: Task[] }>({ anniversaries: [], tasks: [] });
    const [legacyMode, setLegacyMode] = useState(() => resolveTimeContractTheme());
    const mode = theme.scheduleAppTheme ? resolveTimeContractTheme(theme.scheduleAppTheme) : legacyMode;
    useEffect(() => {
        if (!load) return;
        let generation = 0;
        async function refresh() {
            const current = ++generation;
            setLegacyMode(resolveTimeContractTheme());
            try {
                const [anniversaries, tasks] = await Promise.all([DB.getAllAnniversaries(), DB.getAllTasks()]);
                if (current === generation) setRecords({ anniversaries, tasks });
            } catch (error) {
                console.warn('Time contract desktop records could not load', error);
            }
        }
        void refresh();
        window.addEventListener('focus', refresh);
        window.addEventListener('time-contract-changed', refresh);
        return () => {
            generation++;
            window.removeEventListener('focus', refresh);
            window.removeEventListener('time-contract-changed', refresh);
        };
    }, [load]);

    const featured = featuredAnniversary(records.anniversaries, today);
    const hasFeaturedAnniversary = Boolean(featured);
    useEffect(() => {
        onFeaturedAnniversaryChange?.(hasFeaturedAnniversary);
    }, [hasFeaturedAnniversary, onFeaturedAnniversaryChange]);

    const anniversaryCard = (anniversaryVisible ?? hasFeaturedAnniversary) && <ContractDesktopCard events={records.anniversaries}
        today={today} config={theme.launcherAnniversaryCard} editing={editing} onOpen={record => {
            const entryId = !record && theme.launcherAnniversaryCard?.anniversaryId ? 'widgets' : 'server_events';
            appShortcutLaunch.request({ appId: AppID.Schedule, entryId, resourceId: record?.id, characterId: record?.charId });
            openApp(AppID.Schedule);
        }} />;

    return <div data-launcher-page="calendar" className="launcher-page relative w-full flex-shrink-0 snap-center snap-always flex flex-col px-6 pt-10 pb-8 gap-4 h-full overflow-y-auto no-scrollbar">
        <div className="contract-desktop-calendar w-full max-w-[680px] self-center shrink-0">
            <TimeContractCalendar contentColor={contentColor} openApp={openApp} onEntry={entry => {
                const appId = entry.personal ? AppID.User : AppID.Schedule;
                const entryId = entry.personal ? PERSONAL_TODO_ENTRY : entry.kind === 'anniversary' ? 'server_events' : 'quest';
                appShortcutLaunch.request({ appId, entryId, resourceId: entry.id, characterId: entry.characterId || undefined });
                openApp(appId);
            }} {...records} characters={characters} mode={mode} acnh={acnh} paper={paper} dark={dark} />
        </div>
        {anniversaryLayer}
        {anniversaryHost === undefined ? anniversaryCard : anniversaryHost && createPortal(anniversaryCard, anniversaryHost)}
    </div>;
});
