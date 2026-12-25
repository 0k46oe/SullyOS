// @vitest-environment jsdom
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import Launcher from '../apps/Launcher';
import { AppID, type CharacterProfile, type OSTheme } from '../types';

const os = vi.hoisted(() => ({ current: {} }));
vi.mock('../context/OSContext', () => ({ useOS: () => os.current, isPaperWallpaper: () => false }));
vi.mock('../components/os/AppIcon', () => ({ default: () => React.createElement('span', null, 'App') }));
vi.mock('../components/os/TokenImg', () => ({ default: () => null }));
vi.mock('../components/os/NowPlayingSquareWidget', () => ({ default: () => null }));
vi.mock('../components/os/MobileGameHome', () => ({ default: () => null }));
vi.mock('../components/os/TamagotchiHome', () => ({ default: () => null }));
vi.mock('../components/schedule/ScheduleHomeWidget', () => ({ ScheduleHomeWidget: () => null, ScheduleFullscreenViewer: () => null }));
vi.mock('./blobRef', () => ({ useBlobRefUrl: () => undefined }));
vi.mock('./dailySchedule', () => ({ getDailyScheduleForChar: vi.fn() }));
vi.mock('./db', () => ({ DB: { getAllAnniversaries: async () => [], getAllTasks: async () => [] } }));

it('moves only the anniversary card across pages, keeps the exact placement, and ignores a canceled drag', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const openApp = vi.fn();
    const characters: CharacterProfile[] = [];
    const themeKey = 'os_theme';
    const readTheme = () => JSON.parse(localStorage.getItem(themeKey) || '{}') as OSTheme;
    localStorage.setItem(themeKey, JSON.stringify({ launcherAnniversaryVisible: true }));
    const updateTheme = vi.fn();
    function Home() {
        const [theme, setTheme] = useState(readTheme);
        os.current = {
            theme, openApp, characters, isDataLoaded: true, unreadMessages: {}, virtualTime: { hours: 12, minutes: 0 },
            updateTheme: async (patch: Partial<OSTheme>) => {
                updateTheme(patch);
                const next = { ...readTheme(), ...patch };
                localStorage.setItem(themeKey, JSON.stringify(next));
                setTheme(next);
            },
        };
        return React.createElement(Launcher);
    }

    const rect = (x: number, y: number, width: number, height: number) => new DOMRect(x, y, width, height);
    const query = <T extends HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
    const card = () => query<HTMLButtonElement>('.anniversary-paper');
    const pointer = (target: HTMLElement, type: string, x: number, y: number) => {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
        Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: 'touch' } });
        target.dispatchEvent(event);
    };
    const originalHitTest = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: vi.fn() });
    vi.useFakeTimers();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const viewportWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
    try {
        await act(async () => root.render(React.createElement(Home)));
        const launcher = query('.launcher-desktop');
        const scroller = query('.launcher-pages');
        const calendarPage = query('[data-launcher-page="calendar"]');
        const page = calendarPage.previousElementSibling as HTMLElement;
        const lastAppPage = Number(page.dataset.launcherPage);
        const scrollTo = vi.fn();
        scroller.scrollTo = scrollTo;
        launcher.setPointerCapture = vi.fn();
        launcher.getBoundingClientRect = () => rect(0, 0, 390, 780);
        card().getBoundingClientRect = () => rect(24, 600, 342, 88);
        const appIcons = Array.from(scroller.querySelectorAll('[data-launcher-kind="app"]'));
        expect(calendarPage.contains(card())).toBe(true);

        await act(async () => {
            scroller.scrollLeft = (lastAppPage + 1) * 390;
            scroller.dispatchEvent(new Event('scroll'));
            pointer(card(), 'pointerdown', 195, 644);
            vi.advanceTimersByTime(520);
        });
        expect(launcher.classList.contains('launcher-editing')).toBe(true);
        await act(async () => {
            pointer(launcher, 'pointermove', 10, 500);
            vi.advanceTimersByTime(560);
        });
        expect(scrollTo).toHaveBeenCalledWith({ left: lastAppPage * 390, behavior: 'smooth' });

        const area = page.querySelector<HTMLElement>('.launcher-anniversary-area')!;
        area.getBoundingClientRect = () => rect(12, 80, 366, 600);
        vi.mocked(document.elementFromPoint).mockReturnValue(page);
        await act(async () => {
            pointer(launcher, 'pointermove', 195, 380);
            pointer(launcher, 'pointerup', 195, 380);
        });
        expect(updateTheme).toHaveBeenCalledTimes(1);
        expect(updateTheme).toHaveBeenLastCalledWith({ launcherAnniversaryPlacement: { page: lastAppPage, x: 0.5, y: 0.5 } });
        expect(page.contains(card())).toBe(true);
        expect(calendarPage.querySelector('.time-contract-calendar')).not.toBeNull();
        expect(Array.from(scroller.querySelectorAll('[data-launcher-kind="app"]'))).toEqual(appIcons);

        card().getBoundingClientRect = () => rect(56, 336, 278, 88);
        await act(async () => {
            pointer(card(), 'pointerdown', 195, 380);
            pointer(launcher, 'pointermove', 300, 500);
            pointer(launcher, 'pointercancel', 300, 500);
        });
        expect(updateTheme).toHaveBeenCalledTimes(1);

        await act(async () => {
            pointer(card(), 'pointerdown', 195, 380);
            pointer(launcher, 'pointermove', 333, 600);
            pointer(launcher, 'pointerup', 333, 600);
        });
        const placement = readTheme().launcherAnniversaryPlacement;
        expect(placement).toMatchObject({ page: lastAppPage, x: 1 });
        expect(placement?.y).toBeCloseTo(0.9296875);

        await act(async () => root.render(React.createElement(Home, { key: 'reopen' })));
        expect(card().closest('[data-launcher-page]')?.getAttribute('data-launcher-page')).toBe(String(lastAppPage));
        expect(card().parentElement?.style.left).toBe('100%');
        expect(card().parentElement?.style.top).toBe(`${placement!.y * 100}%`);
        await act(async () => card().click());
        expect(openApp).toHaveBeenCalledWith(AppID.Schedule);
    } finally {
        await act(async () => root.unmount());
        container.remove();
        localStorage.removeItem(themeKey);
        if (originalHitTest) Object.defineProperty(document, 'elementFromPoint', originalHitTest);
        else Reflect.deleteProperty(document, 'elementFromPoint');
        viewportWidth.mockRestore();
        vi.useRealTimers();
        vi.unstubAllGlobals();
    }
});
