import { describe, expect, it } from 'vitest';
import type { Anniversary, Task } from '../types';
import { anniversaryDropPosition, calendarEntries, featuredAnniversary, isPersonalTodo, shiftCalendarMonth, todoCoversDate } from './timeContract';

const anniversary = (date: string): Anniversary => ({ id: date, date, title: date, charId: 'role' });
const task = (id: string, deadline?: string, isCompleted = false): Task => ({ id, deadline, isCompleted, title: id, supervisorId: 'role', tone: 'gentle', createdAt: 0 });

describe('time contract calendar', () => {
    it('retains the grab offset when placing the anniversary card and clamps it to the page', () => {
        const area = { left: 12, top: 80, width: 360, height: 600 };
        const grab = { x: 0.5, y: 0.5 };
        expect(anniversaryDropPosition(area, { x: 192, y: 380 }, grab)).toEqual({ x: 0.5, y: 0.5 });
        expect(anniversaryDropPosition(area, { x: 12, y: 680 }, grab)).toEqual({ x: 0, y: 1 });
        expect(anniversaryDropPosition(area, { x: 372, y: 80 }, grab)).toEqual({ x: 1, y: 0 });
        expect(anniversaryDropPosition({ ...area, height: 70 }, { x: 372, y: 160 }, grab)).toEqual({ x: 1, y: 0 });
    });
    it('shifts months across year boundaries', () => {
        expect(shiftCalendarMonth('2026-12', 1)).toBe('2027-01');
        expect(shiftCalendarMonth('2026-01', -1)).toBe('2025-12');
    });

    it('shows valid anniversaries and incomplete dated tasks only, in chronological order', () => {
        const events = [anniversary('2026-12-10'), anniversary('2026-12-32'), anniversary('2027-01-01')];
        const tasks = [task('first', '2026-12-02T09:00'), task('done', '2026-12-02', true), task('undated')];
        expect(calendarEntries(events, tasks, '2026-12').map(entry => [entry.kind, entry.id, entry.date])).toEqual([
            ['task', 'first', '2026-12-02'],
            ['anniversary', '2026-12-10', '2026-12-10'],
        ]);
    });

    it('distinguishes role contracts and unassigned personal todos', () => {
        const tasks = [task('contract', '2026-12-02'), { ...task('todo', '2026-12-02'), supervisorId: '' }];
        expect(calendarEntries([anniversary('2026-12-01')], tasks, '2026-12').map(entry => [entry.id, entry.personal])).toEqual([
            ['2026-12-01', false], ['contract', false], ['todo', true],
        ]);
        expect(isPersonalTodo({ ...tasks[1], pactKind: 'goal' })).toBe(false);
        expect(isPersonalTodo({ ...tasks[0], pactKind: 'personal' })).toBe(true);
    });

    it('includes both ends of a personal todo date range until completed', () => {
        const todo = { ...task('todo', '2026-12-04T18:00'), startDate: '2026-12-02', pactKind: 'personal' as const };
        for (const day of ['2026-12-02', '2026-12-03', '2026-12-04']) expect(todoCoversDate(todo, day)).toBe(true);
        expect(todoCoversDate(todo, '2026-12-05')).toBe(false);
        expect(todoCoversDate({ ...todo, isCompleted: true }, '2026-12-03')).toBe(false);
    });

    it('picks the nearest upcoming anniversary, falling back to the latest past one', () => {
        const records = [anniversary('2026-12-29'), anniversary('2026-12-20'), anniversary('2026-12-27')];
        expect(featuredAnniversary(records, '2026-12-25')?.record.date).toBe('2026-12-27');
        expect(featuredAnniversary(records, '2026-12-29')?.days).toBe(0);
        expect(featuredAnniversary(records, '2026-12-31')).toMatchObject({ days: -2, record: { date: '2026-12-29' } });
        expect(featuredAnniversary([anniversary('invalid')], '2026-12-25')).toBeUndefined();
    });
});
