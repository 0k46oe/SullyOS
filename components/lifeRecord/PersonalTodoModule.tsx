import React, { useEffect, useRef, useState } from 'react';
import type { Task } from '../../types';
import { useLocalDateKey } from '../../hooks/useLocalDateKey';
import { useLocalBackHandler } from '../../hooks/useLocalBackHandler';
import { DB } from '../../utils/db';
import { addLocalDays, parseLocalDateKey } from '../../utils/localDate';
import { isPersonalTodo, notifyTimeContractChanged, todoCoversDate } from '../../utils/timeContract';
import ConfirmDialog from '../os/ConfirmDialog';
import Modal from '../os/Modal';

type Draft = { original?: Task; title: string; startDate: string; deadline: string; timeSlot: string };
const chip = 'rounded-lg border border-sky-100 bg-white px-2.5 py-1.5 text-xs font-semibold text-sky-800 disabled:opacity-50';
const field = 'block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-base';

export default function PersonalTodoModule({ launch, onChanged }: { launch?: { resourceId?: string }; onChanged?: () => void }) {
    const today = useLocalDateKey();
    const [day, setDay] = useState(today);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [retry, setRetry] = useState(0);
    const [loadError, setLoadError] = useState(false);
    const [writeError, setWriteError] = useState('');
    const [draft, setDraft] = useState<Draft>();
    const [deleteTarget, setDeleteTarget] = useState<Task>();
    const [saving, setSaving] = useState(false);
    const [showCompleted, setShowCompleted] = useState(false);
    const focusedRow = useRef<HTMLLIElement>(null);
    const target = tasks.find(task => task.id === launch?.resourceId);

    useEffect(() => {
        let current = true;
        setLoadError(false);
        DB.getAllTasks().then(records => {
            if (!current) return;
            setTasks(records.filter(isPersonalTodo));
            setLoaded(true);
        }).catch(() => { if (current) setLoadError(true); });
        return () => { current = false; };
    }, [retry]);

    useEffect(() => {
        if (!launch) return;
        const date = target?.deadline?.slice(0, 10) || target?.startDate;
        setDay(date && parseLocalDateKey(date) ? date : today);
        if (target?.isCompleted) setShowCompleted(true);
    }, [launch, target?.id, today]);

    useEffect(() => {
        if (target) focusedRow.current?.scrollIntoView?.({ block: 'nearest' });
    }, [launch, target?.id, day, showCompleted]);

    useLocalBackHandler(() => {
        if (!saving) {
            setDraft(undefined);
            setDeleteTarget(undefined);
            setWriteError('');
        }
        return true;
    }, 100, !!draft || !!deleteTarget);

    async function write(task: Task, remove = false) {
        if (saving) return false;
        setSaving(true);
        setWriteError('');
        try {
            if (remove) await DB.deleteTask(task.id);
            else await DB.saveTask(task);
            setTasks(current => remove ? current.filter(item => item.id !== task.id)
                : current.some(item => item.id === task.id) ? current.map(item => item.id === task.id ? task : item) : [...current, task]);
            notifyTimeContractChanged();
            onChanged?.();
            return true;
        } catch {
            setWriteError('待办未能保存，请重试。');
            return false;
        } finally { setSaving(false); }
    }

    function openEditor(task?: Task) {
        setWriteError('');
        setDraft({ original: task, title: task?.title || '', startDate: task?.startDate || '',
            deadline: task ? task.deadline?.slice(0, 10) || '' : day, timeSlot: task?.timeSlot || '' });
    }

    async function saveDraft(event: React.FormEvent) {
        event.preventDefault();
        if (!draft || !draft.title.trim()) return;
        if (draft.startDate && draft.deadline && draft.startDate > draft.deadline) {
            setWriteError('截止日期不能早于开始日期。');
            return;
        }
        const task: Task = {
            ...(draft.original || { id: crypto.randomUUID(), tone: 'gentle', createdAt: Date.now(), isCompleted: false }),
            title: draft.title.trim(), pactKind: 'personal', supervisorId: '',
            startDate: draft.startDate || undefined,
            deadline: draft.deadline === draft.original?.deadline?.slice(0, 10) ? draft.original?.deadline : draft.deadline || draft.startDate || undefined,
            timeSlot: draft.timeSlot.trim() || undefined,
        };
        if (await write(task)) setDraft(undefined);
    }

    const monday = addLocalDays(day, -((parseLocalDateKey(day)!.getDay() + 6) % 7));
    const pending = tasks.filter(task => !task.isCompleted).sort((left, right) =>
        (left.deadline || '9999').localeCompare(right.deadline || '9999') || right.createdAt - left.createdAt);
    const completed = tasks.filter(task => task.isCompleted).sort((left, right) => (right.completedAt || 0) - (left.completedAt || 0));
    const daily = pending.filter(task => todoCoversDate(task, day));
    const other = pending.filter(task => !todoCoversDate(task, day));
    const taskRow = (task: Task) => {
        const dates = [...new Set([task.startDate, task.deadline?.slice(0, 10)].filter(Boolean))].join(' – ');
        const focused = target?.id === task.id;
        return <li key={task.id} ref={focused ? focusedRow : undefined} data-focused={focused} data-todo-id={task.id}
            className={`flex items-start gap-2 rounded-lg px-2 py-2 ${focused ? 'bg-sky-100 ring-1 ring-sky-400' : 'border-b border-dashed border-sky-100'}`}>
            <label className="flex flex-1 min-w-0 items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1.5 accent-sky-600" checked={task.isCompleted} disabled={saving} aria-label={task.title}
                    onChange={() => void write({ ...task, isCompleted: !task.isCompleted, completedAt: task.isCompleted ? undefined : Date.now() })} />
                <span className="min-w-0 break-words"><span className={task.isCompleted ? 'line-through opacity-65' : 'font-semibold'}>{task.title}</span>
                    {(dates || task.timeSlot) && <small className="block text-[11px] text-slate-500">{[dates, task.timeSlot].filter(Boolean).join(' · ')}</small>}
                </span>
            </label>
            <button type="button" className={chip} disabled={saving} aria-label={`编辑：${task.title}`} onClick={() => openEditor(task)}>编辑</button>
            <button type="button" className={chip} disabled={saving} aria-label={`删除：${task.title}`} onClick={() => setDeleteTarget(task)}>删除</button>
        </li>;
    };

    return <section aria-label="个人待办" className="space-y-3.5 rounded-xl border border-sky-100 bg-sky-50/60 p-3.5 text-slate-700">
        <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">我的区间待办</h2>
            <button type="button" className="rounded-full bg-sky-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                disabled={!loaded || saving} onClick={() => openEditor()}>＋ 新建待办</button>
        </div>
        <div className="rounded-xl border border-sky-100 bg-white/70 p-2.5">
            <div className="mb-2 flex items-center justify-between gap-1">
                <button type="button" className={chip} onClick={() => setDay(addLocalDays(day, -7))}>‹ 上周</button>
                <input className="min-w-0 rounded border border-sky-100 bg-white p-1 text-xs" type="date" aria-label="待办日期" value={day}
                    onChange={event => { if (parseLocalDateKey(event.target.value)) setDay(event.target.value); }} />
                <button type="button" className={chip} onClick={() => setDay(addLocalDays(day, 7))}>下周 ›</button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
                {Array.from({ length: 7 }, (_, index) => {
                    const date = addLocalDays(monday, index);
                    const marked = pending.some(task => todoCoversDate(task, date));
                    return <button key={date} type="button" aria-label={`${date}${marked ? ' 有待办' : ''}`} aria-pressed={date === day}
                        className={`flex flex-col items-center rounded-lg py-1.5 text-xs ${date === day ? 'bg-sky-700 text-white' : 'text-sky-800'}`} onClick={() => setDay(date)}>
                        <small>{'一二三四五六日'[index]}</small><span>{Number(date.slice(-2))}</span><span aria-hidden="true" className="h-1.5">{marked ? '·' : ''}</span>
                    </button>;
                })}
            </div>
            {day !== today && <button type="button" className="mt-2 text-xs text-sky-800" onClick={() => setDay(today)}>回到今天</button>}
        </div>
        {loadError && <p role="alert" className="text-xs">无法读取待办。 <button type="button" className={chip} onClick={() => setRetry(retry + 1)}>重试</button></p>}
        {!loaded && !loadError && <p className="text-xs">正在读取待办…</p>}
        {loaded && <>
            <h3 className="text-xs font-bold text-sky-800">{day === today ? '今日待办' : `${day} 待办`}</h3>
            {daily.length ? <ul>{daily.map(taskRow)}</ul> : <p className="text-xs text-slate-500">这一天没有待办。</p>}
            {!!other.length && <><h3 className="text-xs font-bold text-sky-800">其他未完成</h3><ul>{other.map(taskRow)}</ul></>}
            {!!completed.length && <div>
                <button type="button" className={chip} aria-expanded={showCompleted} onClick={() => setShowCompleted(!showCompleted)}>已完成 · {completed.length}</button>
                {showCompleted && <ul>{completed.map(taskRow)}</ul>}
            </div>}
        </>}
        {!draft && writeError && <p role="alert" className="text-xs text-red-700">{writeError}</p>}
        {draft && <Modal isOpen title={draft.original ? '编辑待办' : '新建待办'} onClose={() => { if (!saving) setDraft(undefined); }}
            footer={<>
                <button type="button" className={`flex-1 ${chip}`} disabled={saving} onClick={() => { setDraft(undefined); setWriteError(''); }}>取消</button>
                <button type="submit" form="personal-todo-form" className="flex-1 rounded-lg bg-sky-700 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={saving}>保存待办</button>
            </>}>
            <form id="personal-todo-form" className="space-y-3 text-xs" onSubmit={saveDraft}>
                <label className="block">待办名称<input required className={field} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
                <label className="block">开始日期（选填）<input type="date" className={field} value={draft.startDate} onChange={event => setDraft({ ...draft, startDate: event.target.value })} /></label>
                <label className="block">截止日期（选填）<input type="date" className={field} value={draft.deadline} onChange={event => setDraft({ ...draft, deadline: event.target.value })} /></label>
                <label className="block">时间备注（选填）<input className={field} placeholder="例如：晚上八点" value={draft.timeSlot} onChange={event => setDraft({ ...draft, timeSlot: event.target.value })} /></label>
                {writeError && <p role="alert" className="text-red-700">{writeError}</p>}
            </form>
        </Modal>}
        {deleteTarget && <ConfirmDialog isOpen title="删除待办？" message={`删除「${deleteTarget.title}」后无法恢复。`} confirmText="删除" variant="danger"
            onCancel={() => setDeleteTarget(undefined)} onConfirm={() => { setDeleteTarget(undefined); void write(deleteTarget, true); }} />}
    </section>;
}
