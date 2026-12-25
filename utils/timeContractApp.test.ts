// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import ScheduleApp from '../apps/ScheduleApp';
import type { Anniversary, Task } from '../types';
import { getLocalDateKey } from './localDate';

const { db, os } = vi.hoisted(() => ({
    db: { getAllTasks: vi.fn(), getAllAnniversaries: vi.fn(), saveAnniversary: vi.fn(), saveContractTask: vi.fn(), getAsset: vi.fn(async () => '') },
    os: { theme: {}, characters: [{ id: 'alpha', name: '角色甲' }, { id: 'beta', name: '角色乙' }], characterGroups: [], userProfile: { name: '我' }, closeApp: vi.fn(), openApp: vi.fn(), activeCharacterId: 'alpha', addToast: vi.fn() },
}));
vi.mock('./db', () => ({ DB: db }));
vi.mock('../context/OSContext', () => ({ useOS: () => os }));
vi.mock('./context', () => ({ ContextBuilder: {} }));
vi.mock('./memoryPalace/pipeline', () => ({ injectMemoryPalace: vi.fn() }));
vi.mock('../hooks/useLocalBackHandler', () => ({ useLocalBackHandler: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

it('opens role books, filters and edits an anniversary, and completes a habit into the chronicle', async () => {
    const today = getLocalDateKey();
    const anniversaries: Anniversary[] = [
        { id: 'legacy', title: '旧纪念日', charId: 'alpha', date: today },
        { id: 'elapsed', title: '累计日', charId: 'alpha', date: '2000-01-02', kind: 'elapsed' },
        { id: 'past', title: '过去日', charId: 'alpha', date: '2000-01-03' },
        { id: 'other', title: '其他角色纪念日', charId: 'beta', date: today },
    ];
    const tasks: Task[] = [
        { id: 'habit', title: '散步习惯', supervisorId: 'alpha', tone: 'gentle', pactKind: 'habit', targetCount: 1, isCompleted: false, createdAt: 1 },
        { id: 'capsule', title: '给未来的信', supervisorId: 'alpha', tone: 'gentle', pactKind: 'capsule', capsuleNote: '封存文字', deadline: today, isCompleted: false, createdAt: 1 },
        { id: 'todo', title: '个人待办', supervisorId: '', tone: 'gentle', pactKind: 'personal', deadline: today, isCompleted: false, createdAt: 1 },
    ];
    db.getAllAnniversaries.mockImplementation(async () => [...anniversaries]);
    db.getAllTasks.mockImplementation(async () => [...tasks]);
    db.saveAnniversary.mockImplementation(async (record: Anniversary) => { anniversaries[anniversaries.findIndex(item => item.id === record.id)] = record; });
    db.saveContractTask.mockImplementation(async (record: Task) => { tasks[tasks.findIndex(item => item.id === record.id)] = record; });
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const byText = (label: string) => [...host.querySelectorAll('button')].find(button => button.textContent?.trim() === label);
    const click = (button?: HTMLButtonElement | null) => act(async () => { expect(button).toBeTruthy(); button?.click(); });
    const byLabel = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    const body = () => host.textContent;
    try {
        await act(async () => root.render(React.createElement(ScheduleApp)));
        await click(byText('全局月历'));
        expect(host.querySelector('.tc-calendar-spread .time-contract-calendar')).not.toBeNull();
        expect(body()).toContain('个人待办');
        await click(byLabel('返回选角'));
        await click([...host.querySelectorAll<HTMLButtonElement>('.tc-chooser-row')].find(button => button.textContent?.includes('角色甲')));
        expect(['全部', '即将到来', '累积中', '已过去'].every(label => !!byText(label))).toBe(true);
        await click(byText('累积中'));
        expect(body()).toContain('累计日');
        expect(body()).not.toContain('过去日');
        await click(byText('全部'));
        await click(byLabel('更多操作：旧纪念日'));
        await click(byLabel('编辑纪念日 旧纪念日'));
        const owner = host.querySelector<HTMLSelectElement>('.tc-role select')!;
        await act(async () => { owner.value = 'beta'; owner.dispatchEvent(new Event('change', { bubbles: true })); });
        await click(byText('保存纪念日'));
        expect(anniversaries.find(record => record.id === 'legacy')?.charId).toBe('beta');
        expect(body()).not.toContain('旧纪念日');
        await click(byText('约定'));
        expect(['进行中', '时光胶囊', '履约册'].every(label => !!byText(label))).toBe(true);
        expect(body()).not.toContain('个人待办');
        await click(byText('今日打卡'));
        expect(tasks[0]).toMatchObject({ isCompleted: true, checkInDates: [today] });
        await click(byText('履约册'));
        expect(body()).toContain('散步习惯');
        await click(byText('时光胶囊'));
        await click(byText('拆开胶囊'));
        expect(tasks[1].isCompleted).toBe(true);
        expect(body()).toContain('封存文字');
        await click(byLabel('返回选角'));
        await click([...host.querySelectorAll<HTMLButtonElement>('.tc-chooser-row')].find(button => button.textContent?.includes('角色乙')));
        expect(body()).toContain('旧纪念日');
        await click(byText('月历'));
        expect(host.querySelector('.contract-agenda-filter')).toBeNull();
        expect(body()).not.toContain('个人待办');
    } finally {
        await act(async () => root.unmount());
        host.remove();
    }
}, 15000);
