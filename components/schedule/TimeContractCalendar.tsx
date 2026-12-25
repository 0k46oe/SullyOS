import { BookOpen } from '@phosphor-icons/react';
import React, { useMemo, useState } from 'react';
import { AppID, type Anniversary, type CharacterProfile, type Task } from '../../types';
import { useLocalDateKey } from '../../hooks/useLocalDateKey';
import { parseLocalDateKey } from '../../utils/localDate';
import { calendarEntries, isPersonalTodo, shiftCalendarMonth, type TimeContractTheme } from '../../utils/timeContract';
import './TimeContractCalendar.css';

type CalendarEntry = ReturnType<typeof calendarEntries>[number];
const agendaFilters = [['all', '全部'], ['contract', '契约'], ['personal', '待办']] as const;

interface Props {
    contentColor?: string;
    openApp?: (id: AppID) => void;
    onEntry: (entry: Pick<CalendarEntry, 'kind'> & Partial<CalendarEntry>) => void;
    anniversaries: Anniversary[];
    tasks: Task[];
    characters: CharacterProfile[];
    mode: TimeContractTheme;
    contractsOnly?: boolean;
    scopeLabel?: string;
    acnh?: boolean;
    paper?: boolean;
    dark?: boolean;
}

export default function TimeContractCalendar({ contentColor, openApp, onEntry, anniversaries, tasks, characters, mode, contractsOnly, scopeLabel, acnh, paper, dark }: Props) {
    const today = useLocalDateKey();
    const [month, setMonth] = useState(() => today.slice(0, 7));
    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [page, setPage] = useState(0);
    const [filter, setFilter] = useState<typeof agendaFilters[number][0]>('all');
    const monthEntries = useMemo(() => calendarEntries(anniversaries, tasks, month).filter(entry => !contractsOnly || !entry.personal), [anniversaries, tasks, month, contractsOnly]);
    const matchesFilter = (personal = false) => contractsOnly ? !personal : filter === 'all' || personal === (filter === 'personal');
    const visibleEntries = monthEntries.filter(entry => (!selectedDate || entry.date === selectedDate) && matchesFilter(entry.personal));
    const pageCount = Math.max(1, Math.ceil(visibleEntries.length / 50));
    const safePage = Math.min(page, pageCount - 1);
    const first = parseLocalDateKey(`${month}-01`)!;
    const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const monthLabel = `${first.getFullYear()}年${first.getMonth() + 1}月`;
    const undated = tasks.filter(task => !task.isCompleted && !task.deadline);
    const translucent = mode === 'system' && !paper && !acnh;
    const changeMonth = (amount: number) => {
        setMonth(shiftCalendarMonth(month, amount));
        setSelectedDate(null);
        setPage(0);
    };

    return <section aria-label={openApp ? '时光契约桌面日历' : '时光契约月历'} data-theme={mode} data-dark={mode === 'cyber' || (mode === 'system' && !!dark)} data-translucent={translucent}
        style={translucent && contentColor ? ({ '--ink': contentColor, '--accent': contentColor } as React.CSSProperties) : undefined}
        className="time-contract-calendar w-full h-full flex flex-col min-h-0 overflow-hidden">
        <div className="contract-month-panel shrink-0">
            <div className="contract-month-heading flex items-center gap-1">
                <h2 className="flex-1 min-w-0"><span>{first.getFullYear()}年</span>{first.getMonth() + 1}月 {scopeLabel && <small>{scopeLabel}</small>}</h2>
                <button aria-label="上个月" className="w-9 h-9 rounded-full" onClick={() => changeMonth(-1)}>‹</button>
                <button aria-label="下个月" className="w-9 h-9 rounded-full" onClick={() => changeMonth(1)}>›</button>
                {openApp && <button aria-label="打开时光契约" title="打开时光契约" className="contract-open-book" onClick={() => openApp(AppID.Schedule)}><BookOpen size={19} aria-hidden="true" /></button>}
            </div>
            <div className="contract-weekdays grid grid-cols-7 text-center">{['日', '一', '二', '三', '四', '五', '六'].map(day => <span key={day}>{day}</span>)}</div>
            <div className="contract-dates grid grid-cols-7">
                {Array.from({ length: 42 }, (_, index) => {
                    const day = index - first.getDay() + 1;
                    if (day < 1 || day > days) return <span key={index} className="contract-day h-7" />;
                    const date = `${month}-${String(day).padStart(2, '0')}`;
                    const anniversary = monthEntries.some(entry => entry.date === date && entry.kind === 'anniversary');
                    const contract = monthEntries.some(entry => entry.date === date && entry.kind === 'task' && !entry.personal);
                    const personal = monthEntries.some(entry => entry.date === date && entry.personal);
                    return <button key={index} aria-label={`${date}${anniversary ? ' 纪念日' : ''}${contract ? ' 约定' : ''}${personal ? ' 待办' : ''}`} aria-pressed={selectedDate === date}
                        onClick={() => { setSelectedDate(selectedDate === date ? null : date); setPage(0); }} aria-current={today === date ? 'date' : undefined}
                        className={`contract-day relative ${anniversary ? 'has-anniversary' : ''}`}>
                        <span className="contract-day-number">{day}</span>{(contract || personal) && <span aria-hidden="true" className="contract-task-dot" />}
                    </button>;
                })}
            </div>
            <div className="contract-key flex justify-between"><span>○ 纪念日　· 约定{!contractsOnly && ' / 待办'}</span><button onClick={() => { setMonth(today.slice(0, 7)); setSelectedDate(today); setPage(0); }}>今天</button></div>
        </div>
        <div className="contract-agenda flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="contract-agenda-heading flex items-center gap-2 shrink-0">
                <h3 className="flex-1">{selectedDate ? `${monthLabel}${Number(selectedDate.slice(-2))}日` : '本月记事'} <span> / {visibleEntries.length} 项</span></h3>
                {!contractsOnly && <div className="contract-agenda-filter shrink-0" role="group" aria-label="记事筛选">
                    {agendaFilters.map(([key, label]) => <button key={key} type="button" aria-pressed={key === filter} onClick={() => { setFilter(key); setPage(0); }}>{label}</button>)}
                </div>}
                {selectedDate && <button className="text-[11px] py-2" onClick={() => { setSelectedDate(null); setPage(0); }}>整月</button>}
            </div>
            <div key={`${month}-${selectedDate}-${filter}-${safePage}`} data-calendar-list className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain no-scrollbar">
                {visibleEntries.slice(safePage * 50, safePage * 50 + 50).map(entry => {
                    const name = characters.find(character => character.id === entry.characterId)?.name;
                    return <button key={`${entry.kind}-${entry.id}`} onClick={() => onEntry(entry)} className="contract-record flex gap-3 w-full py-3 text-left">
                        <span className="contract-entry-date shrink-0">{entry.date.slice(5).replace('-', '/')}</span>
                        <span className="min-w-0"><span className="block text-sm font-medium break-words">{entry.title}</span><span className="block text-[10px] mt-1 opacity-70">{entry.kind === 'anniversary' ? '纪念日' : entry.personal ? '待办' : '约定'}{name && ` · ${name}`}</span></span>
                    </button>;
                })}
                {!visibleEntries.length && <p className="text-xs opacity-70 py-5 text-center">{selectedDate ? '这一天没有安排' : '这个月没有安排'}</p>}
            </div>
            {pageCount > 1 && <div className="flex items-center justify-between text-xs shrink-0 pt-2"><button disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>上一页</button><span>{safePage + 1}/{pageCount}</span><button disabled={safePage + 1 >= pageCount} onClick={() => setPage(safePage + 1)}>下一页</button></div>}
            {[false, true].filter(matchesFilter).map(personal => {
                const count = undated.filter(task => isPersonalTodo(task) === personal).length;
                return count > 0 && <button key={String(personal)} type="button" className="shrink-0 text-[11px] pt-2 text-left opacity-75"
                    onClick={() => onEntry({ kind: 'task', personal })}>另有 {count} 项未设日期的{personal ? '待办' : '约定'} ›</button>;
            })}
        </div>
    </section>;
}
