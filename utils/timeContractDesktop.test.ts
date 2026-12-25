// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppID } from '../types';
import TimeContractCalendar from '../components/schedule/TimeContractCalendar';
import TimeContractDesktop from '../components/schedule/TimeContractDesktop';
import PersonalTodoModule from '../components/lifeRecord/PersonalTodoModule';
import type { Task } from '../types';
import { appShortcutLaunch } from './appShortcutLaunch';
import { getLocalDateKey } from './localDate';
import { notifyTimeContractChanged, PERSONAL_TODO_ENTRY } from './timeContract';

const db = vi.hoisted(() => ({ getAllAnniversaries: vi.fn(), getAllTasks: vi.fn(), saveTask: vi.fn(), deleteTask: vi.fn() }));
vi.mock('./db', () => ({ DB: db }));
const os = vi.hoisted(() => ({ theme: {} as import('../types').OSTheme, characters: [], userProfile: { name: '我' } }));
vi.mock('../context/OSContext', () => ({ useOS: () => os }));

afterEach(() => {
    localStorage.clear();
    os.theme = {} as import('../types').OSTheme;
    appShortcutLaunch.consume(AppID.Schedule);
    appShortcutLaunch.consume(AppID.User);
    vi.resetAllMocks();
});

describe('time contract desktop', () => {
    it('keeps a created, edited, completed, restored, and deleted personal todo in sync with the desktop', async () => {
        const host = document.createElement('div');
        const root = createRoot(host);
        const openApp = vi.fn();
        const today = getLocalDateKey();
        const stored: Task[] = [{ id: 'role', title: '角色约定', tone: 'gentle', supervisorId: 'role', deadline: today, createdAt: 1, isCompleted: false }];
        const desktop = () => React.createElement(TimeContractDesktop, { contentColor: '#222', openApp, characters: [], acnh: false, paper: true, dark: false, load: true });
        const render = (launch?: { resourceId?: string }) => React.createElement(React.Fragment, null, desktop(), React.createElement(PersonalTodoModule, { launch }));
        const button = (label: string) => Array.from(host.querySelectorAll('button')).find(element => element.textContent?.trim() === label)!;
        const record = () => host.querySelector<HTMLButtonElement>('.contract-record');
        const editTitle = async (text: string) => {
            const input = host.querySelector<HTMLInputElement>('#personal-todo-form input')!;
            await act(async () => {
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
                input.dispatchEvent(new Event('input', { bubbles: true }));
            });
        };
        const save = () => act(async () => { host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        db.getAllAnniversaries.mockResolvedValue([]);
        db.getAllTasks.mockImplementation(async () => [...stored]);
        db.saveTask.mockImplementation(async (task: Task) => {
            const index = stored.findIndex(item => item.id === task.id);
            if (index < 0) stored.push(task);
            else stored[index] = task;
        });
        db.deleteTask.mockImplementation(async (id: string) => { stored.splice(stored.findIndex(task => task.id === id), 1); });

        try {
            await act(async () => root.render(render()));
            await act(async () => button('待办').click());
            expect(record()).toBeNull();
            await act(async () => button('＋ 新建待办').click());
            await editTitle('带伞');
            await save();
            expect(stored[1]).toMatchObject({ pactKind: 'personal', supervisorId: '', deadline: today, title: '带伞' });
            expect(record()?.textContent).toContain('带伞');

            await act(async () => record()!.click());
            expect(openApp).toHaveBeenCalledWith(AppID.User);
            const intent = appShortcutLaunch.consume(AppID.User)!;
            await act(async () => root.render(render({ resourceId: intent.resourceId })));
            expect(host.querySelector('[data-todo-id][data-focused="true"]')?.textContent).toContain('带伞');
            await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="编辑：带伞"]')!.click());
            await editTitle('带蓝色雨伞');
            await save();
            expect(record()?.textContent).toContain('带蓝色雨伞');
            await act(async () => host.querySelector<HTMLInputElement>('[aria-label="带蓝色雨伞"]')!.click());
            expect(stored[1].isCompleted).toBe(true);
            expect(record()).toBeNull();
            await act(async () => button('已完成 · 1').click());
            await act(async () => host.querySelector<HTMLInputElement>('[aria-label="带蓝色雨伞"]')!.click());
            expect(record()?.textContent).toContain('带蓝色雨伞');
            await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="删除：带蓝色雨伞"]')!.click());
            await act(async () => Array.from(host.querySelectorAll('button')).filter(element => element.textContent === '删除').at(-1)!.click());
            expect(record()).toBeNull();
            expect(stored.map(task => task.id)).toEqual(['role']);
        } finally {
            await act(async () => root.unmount());
            vi.unstubAllGlobals();
        }
    });

    it('filters monthly and daily entries, resets paging, and opens the matching task', async () => {
        const host = document.createElement('div');
        const root = createRoot(host);
        const openApp = vi.fn();
        const today = getLocalDateKey();
        const otherDay = `${today.slice(0, 7)}-${today.endsWith('-01') ? '02' : '01'}`;
        const makeTask = (id: string, supervisorId: string, deadline?: string) => ({ id, title: id, supervisorId, deadline, tone: 'gentle' as const, isCompleted: false, createdAt: 0 });
        const tasks = [makeTask('角色约定', 'role', today), makeTask('今天待办', '', today), makeTask('其他日期待办', '', otherDay),
            makeTask('未定约定', 'role'), makeTask('未定待办', ''),
            ...Array.from({ length: 50 }, (_, index) => makeTask(`其他约定 ${index}`, 'role', otherDay))];
        const anniversaries = [{ id: 'anniversary', title: '纪念日记录', date: today, charId: 'role' }];
        const button = (label: string) => Array.from(host.querySelectorAll('button')).find(element => element.textContent === label);
        const titles = () => Array.from(host.querySelectorAll('.contract-record .font-medium'), element => element.textContent);
        const heading = () => host.querySelector('.contract-agenda-heading h3')?.textContent?.replace(/\s+/g, ' ');
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        db.getAllAnniversaries.mockResolvedValue(anniversaries);
        db.getAllTasks.mockResolvedValue(tasks);

        try {
            await act(async () => root.render(React.createElement(TimeContractDesktop, { contentColor: '#222', openApp, characters: [], acnh: false, paper: true, dark: false, load: true })));
            expect(host.querySelector('.contract-key')?.textContent).toContain('约定 / 待办');
            expect(heading()).toBe('本月记事 / 54 项');
            expect(button('全部')?.getAttribute('aria-pressed')).toBe('true');
            expect(host.textContent).toContain('未设日期的约定');
            expect(host.textContent).toContain('未设日期的待办');
            await act(async () => button('下一页')?.click());
            const previousList = host.querySelector('[data-calendar-list]');
            expect(titles()).toHaveLength(4);

            await act(async () => button('契约')?.click());
            expect(button('上一页')?.disabled).toBe(true);
            expect(host.querySelector('[data-calendar-list]')).not.toBe(previousList);
            expect(titles()).toHaveLength(50);
            expect(host.textContent).not.toContain('未设日期的待办');
            expect(heading()).toBe('本月记事 / 52 项');

            await act(async () => button('待办')?.click());
            expect(titles()).toHaveLength(2);
            expect(titles()).toContain('其他日期待办');
            expect(host.textContent).not.toContain('未设日期的约定');
            await act(async () => host.querySelector<HTMLButtonElement>('[aria-current="date"]')?.click());
            expect(titles()).toEqual(['今天待办']);
            expect(host.querySelector('.contract-record .mt-1')?.textContent).toBe('待办');
            await act(async () => host.querySelector<HTMLButtonElement>('.contract-record')?.click());
            expect(openApp).toHaveBeenCalledWith(AppID.User);
            expect(appShortcutLaunch.consume(AppID.User)).toEqual({ appId: AppID.User, entryId: PERSONAL_TODO_ENTRY, resourceId: '今天待办' });
            await act(async () => button('全部')?.click());
            expect(titles()).toEqual(['纪念日记录', '角色约定', '今天待办']);

            await act(async () => root.render(React.createElement(TimeContractCalendar, { contractsOnly: true, onEntry: vi.fn(), characters: [], mode: 'system', anniversaries, tasks })));
            expect(host.querySelector('.contract-agenda-filter')).toBeNull();
            expect(host.querySelector('.contract-key')?.textContent).not.toContain('待办');
            expect(host.querySelector('[aria-current="date"]')?.getAttribute('aria-label')).toBe(`${today} 纪念日 约定`);
            expect(heading()).toBe('本月记事 / 52 项');
        } finally {
            await act(async () => root.unmount());
            vi.unstubAllGlobals();
        }
    });

    it('adds an empty anniversary card, hides only the card, and restores its record link', async () => {
        const host = document.createElement('div');
        const root = createRoot(host);
        const openApp = vi.fn();
        const onFeaturedAnniversaryChange = vi.fn();
        const today = getLocalDateKey();
        const card = () => host.querySelector<HTMLButtonElement>('.anniversary-paper');
        const render = (anniversaryVisible?: boolean) => act(async () => root.render(React.createElement(TimeContractDesktop, {
            contentColor: '#222', openApp, characters: [], acnh: false, paper: true, dark: false, load: true,
            anniversaryVisible, onFeaturedAnniversaryChange,
        })));
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        db.getAllAnniversaries.mockResolvedValue([]);
        db.getAllTasks.mockResolvedValue([]);

        try {
            await render();
            expect(card()).toBeNull();
            expect(onFeaturedAnniversaryChange).toHaveBeenLastCalledWith(false);

            await render(true);
            expect(card()?.textContent).toContain('还没有纪念日');
            await act(async () => card()?.click());
            expect(openApp).toHaveBeenLastCalledWith(AppID.Schedule);
            expect(appShortcutLaunch.consume(AppID.Schedule)).toMatchObject({ appId: AppID.Schedule, entryId: 'server_events', resourceId: undefined });

            await render(false);
            db.getAllAnniversaries.mockResolvedValue([{ id: 'a1', title: '初次见面', date: today }]);
            await act(async () => notifyTimeContractChanged());
            expect(card()).toBeNull();
            expect(host.querySelector('[aria-current="date"]')?.getAttribute('aria-label')).toBe(`${today} 纪念日`);
            expect(onFeaturedAnniversaryChange).toHaveBeenLastCalledWith(true);

            await render(true);
            expect(card()?.textContent).toContain('初次见面');
            await act(async () => card()?.click());
            expect(appShortcutLaunch.consume(AppID.Schedule)).toMatchObject({ appId: AppID.Schedule, entryId: 'server_events', resourceId: 'a1' });
        } finally {
            await act(async () => root.unmount());
            vi.unstubAllGlobals();
        }
    });

    it('refreshes records and theme, supports changing month, and opens the matching anniversary', async () => {
        const host = document.createElement('div');
        const root = createRoot(host);
        const openApp = vi.fn();
        const today = getLocalDateKey();
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        db.getAllAnniversaries.mockResolvedValue([]);
        db.getAllTasks.mockResolvedValue([]);

        try {
            await act(async () => root.render(React.createElement(TimeContractDesktop, { contentColor: '#222', openApp, characters: [], acnh: false, paper: true, dark: false, load: true })));
            expect(host.querySelector('.anniversary-paper')).toBeNull();
            db.getAllAnniversaries.mockResolvedValue([{ id: 'a1', title: '初次见面', date: today, charId: 'role' }]);
            localStorage.setItem('schedule_app_theme', 'soft');
            await act(async () => notifyTimeContractChanged());
            expect(host.querySelector('.time-contract-calendar')?.getAttribute('data-theme')).toBe('soft');
            expect(host.querySelector('[aria-current="date"]')?.getAttribute('aria-label')).toBe(`${today} 纪念日`);
            expect(host.querySelector('.anniversary-paper')?.textContent).toContain('初次见面');

            await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="下个月"]')?.click());
            expect(host.querySelector('[aria-current="date"]')).toBeNull();
            const todayButton = Array.from(host.querySelectorAll('button')).find(button => button.textContent === '今天');
            await act(async () => todayButton?.click());
            expect(host.querySelector('[aria-current="date"]')?.getAttribute('aria-pressed')).toBe('true');
            await act(async () => host.querySelector<HTMLButtonElement>('.anniversary-paper')?.click());
            expect(openApp).toHaveBeenCalledWith(AppID.Schedule);
            expect(appShortcutLaunch.consume(AppID.Schedule)).toEqual({ appId: AppID.Schedule, entryId: 'server_events', resourceId: 'a1', characterId: 'role' });
        } finally {
            await act(async () => root.unmount());
            vi.unstubAllGlobals();
        }
    });

    it('opens the pinned card from a different role instead of the automatic nearest record', async () => {
        const host = document.createElement('div');
        const root = createRoot(host);
        const today = getLocalDateKey();
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        os.theme = { launcherAnniversaryCard: { anniversaryId: 'pinned' } } as import('../types').OSTheme;
        db.getAllTasks.mockResolvedValue([]);
        db.getAllAnniversaries.mockResolvedValue([
            { id: 'auto', title: '最近纪念日', date: today, charId: 'role-a' },
            { id: 'pinned', title: '指定纪念日', date: '2000-01-01', charId: 'role-b' },
        ]);
        try {
            await act(async () => root.render(React.createElement(TimeContractDesktop, { contentColor: '#222', openApp: vi.fn(), characters: [], acnh: false, paper: true, dark: false, load: true })));
            const card = host.querySelector<HTMLButtonElement>('[data-launcher-kind="anniversary"]');
            expect(card?.textContent).toContain('指定纪念日');
            expect(host.querySelector('.contract-desktop-calendar .time-contract-calendar')).not.toBeNull();
            await act(async () => card?.click());
            expect(appShortcutLaunch.consume(AppID.Schedule)).toMatchObject({ resourceId: 'pinned', characterId: 'role-b' });
        } finally {
            await act(async () => root.unmount());
            vi.unstubAllGlobals();
        }
    });
});
