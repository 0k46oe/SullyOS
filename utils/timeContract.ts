import type { Anniversary, Task } from '../types';
import { getCalendarDayDifference, getLocalDateKey, parseLocalDateKey } from './localDate';

export const TIME_CONTRACT_THEMES = ['system', 'cyber', 'soft', 'minimal'] as const;
export type TimeContractTheme = typeof TIME_CONTRACT_THEMES[number];

export function resolveTimeContractTheme(): TimeContractTheme {
    try {
        const saved = localStorage.getItem('schedule_app_theme') as TimeContractTheme | null;
        if (saved && TIME_CONTRACT_THEMES.includes(saved)) return saved;
    } catch { /* Storage can be unavailable in previews. */ }
    return 'system';
}

export function shiftCalendarMonth(month: string, amount: number): string {
    const date = parseLocalDateKey(`${month}-01`);
    if (!date) return month;
    date.setMonth(date.getMonth() + amount);
    return getLocalDateKey(date).slice(0, 7);
}

export const PERSONAL_TODO_ENTRY = 'life_todo';
export const ANNIVERSARY_CARD_HEIGHT = 88;
export const ANNIVERSARY_CARD_WIDTH_RATIO = 0.76;
export const ANNIVERSARY_CARD_MAX_WIDTH = 360;

export function anniversaryDropPosition(
    area: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
    point: { x: number; y: number },
    grab: { x: number; y: number },
) {
    const width = Math.min(area.width * ANNIVERSARY_CARD_WIDTH_RATIO, ANNIVERSARY_CARD_MAX_WIDTH);
    const fraction = (offset: number, room: number) => room > 0 ? Math.max(0, Math.min(1, offset / room)) : 0;
    return {
        x: fraction(point.x - area.left - width * grab.x, area.width - width),
        y: fraction(point.y - area.top - ANNIVERSARY_CARD_HEIGHT * grab.y, area.height - ANNIVERSARY_CARD_HEIGHT),
    };
}

export const isPersonalTodo = (task: Task) => task.pactKind ? task.pactKind === 'personal' : !task.supervisorId;

export function todoCoversDate(task: Task, day: string): boolean {
    const end = task.deadline?.slice(0, 10) || task.startDate;
    const start = task.startDate || end;
    return !task.isCompleted && !!start && !!end && start <= day && day <= end;
}

export function calendarEntries(anniversaries: Anniversary[], tasks: Task[], month: string) {
    return [
        ...anniversaries.map(record => ({ id: record.id, kind: 'anniversary' as const, title: record.title, date: record.date, characterId: record.charId, personal: false })),
        ...tasks.flatMap(task => !task.isCompleted && task.deadline ? [{ id: task.id, kind: 'task' as const, title: task.title, date: task.deadline.slice(0, 10), characterId: task.supervisorId || undefined, personal: isPersonalTodo(task) }] : []),
    ].filter(entry => entry.date.startsWith(`${month}-`) && parseLocalDateKey(entry.date))
        .sort((left, right) => left.date.localeCompare(right.date) || left.kind.localeCompare(right.kind));
}

export function featuredAnniversary(anniversaries: Anniversary[], today: string) {
    const records = anniversaries.flatMap(record => {
        const days = getCalendarDayDifference(today, record.date);
        return days === null ? [] : [{ record, days }];
    }).sort((left, right) => left.days - right.days);
    return records.find(item => item.days >= 0) ?? records[records.length - 1];
}

export function notifyTimeContractChanged(): void {
    window.dispatchEvent(new Event('time-contract-changed'));
}
