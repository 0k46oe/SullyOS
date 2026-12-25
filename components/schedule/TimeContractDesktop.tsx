import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppID, type Anniversary, type CharacterProfile, type Task } from '../../types';
import { DB } from '../../utils/db';
import { useLocalDateKey } from '../../hooks/useLocalDateKey';
import { appShortcutLaunch } from '../../utils/appShortcutLaunch';
import { ANNIVERSARY_CARD_HEIGHT, featuredAnniversary, PERSONAL_TODO_ENTRY, resolveTimeContractTheme } from '../../utils/timeContract';
import TimeContractCalendar from './TimeContractCalendar';
import '../launcher/widgets/AnniversaryWidget.css';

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
    const [records, setRecords] = useState<{ anniversaries: Anniversary[]; tasks: Task[] }>({ anniversaries: [], tasks: [] });
    const [mode, setMode] = useState(resolveTimeContractTheme);
    useEffect(() => {
        if (!load) return;
        let generation = 0;
        async function refresh() {
            const current = ++generation;
            setMode(resolveTimeContractTheme());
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

    const openEntry = (entry: { kind: 'anniversary' | 'task'; id?: string; characterId?: string; personal?: boolean }) => {
        const appId = entry.personal ? AppID.User : AppID.Schedule;
        const entryId = entry.personal ? PERSONAL_TODO_ENTRY : entry.kind === 'anniversary' ? 'server_events' : 'quest';
        appShortcutLaunch.request({ appId, entryId, resourceId: entry.id, characterId: entry.characterId });
        openApp(appId);
    };

    const anniversaryCard = (anniversaryVisible ?? hasFeaturedAnniversary) && <button type="button"
            data-launcher-item="anniversary" data-launcher-kind="anniversary"
            style={{ height: ANNIVERSARY_CARD_HEIGHT, touchAction: 'none' }}
            className={`anniversary-paper anniversary-compact w-full shrink-0 ${editing ? 'launcher-edit-item' : ''}`}
            onClick={() => { if (!editing) openEntry({ kind: 'anniversary', id: featured?.record.id, characterId: featured?.record.charId }); }}>
            <span className="anniversary-tape" aria-hidden="true" />
            {featured ? <>
                <span className="anniversary-figures">
                    {featured.days === 0 ? <span className="anniversary-today">就是今天</span> : <>
                        <span className="anniversary-counter">{String(Math.abs(featured.days)).padStart(2, '0')}</span>
                        <span className="anniversary-unit">{featured.days > 0 ? '天后' : '天前'}</span>
                    </>}
                </span>
                <span className="anniversary-caption"><span className="sully-widget-title">{featured.record.title}</span><time className="sully-widget-time" dateTime={featured.record.date}>{featured.record.date.replaceAll('-', '.')}</time></span>
            </> : <span className="anniversary-caption">
                <span className="sully-widget-title">纪念日</span>
                <span className="anniversary-unit">还没有纪念日，点此查看</span>
            </span>}
        </button>;

    return <div data-launcher-page="calendar" className="launcher-page relative w-full flex-shrink-0 snap-center snap-always flex flex-col px-6 pt-10 pb-8 gap-4 h-full overflow-y-auto no-scrollbar">
        <div className="flex-1 min-h-[350px]">
            <TimeContractCalendar contentColor={contentColor} openApp={openApp} onEntry={openEntry} {...records} characters={characters} mode={mode} acnh={acnh} paper={paper} dark={dark} />
        </div>
        {anniversaryLayer}
        {anniversaryHost === undefined ? anniversaryCard : anniversaryHost && createPortal(anniversaryCard, anniversaryHost)}
    </div>;
});
