import React, { useState } from 'react';
import { CaretDown, Check } from '@phosphor-icons/react';
import type { Anniversary, OSTheme } from '../../types';
import { useOS } from '../../context/OSContext';
import { useLocalDateKey } from '../../hooks/useLocalDateKey';
import AnniversaryChoices from './AnniversaryChoices';
import ContractDesktopCard from './ContractDesktopCard';
import { usePhotoPicker } from './contractPhoto';

export default function ContractWidgetPage({ events }: { events: Anniversary[] }) {
    const { theme, updateTheme, addToast } = useOS();
    const today = useLocalDateKey();
    const [opened, setOpened] = useState(false);
    const [saving, setSaving] = useState(false);
    const config = theme.launcherAnniversaryCard ?? {};
    const current = config.anniversaryId ?? '';
    const selected = events.find(event => event.id === current);
    const save = async (patch: Partial<NonNullable<OSTheme['launcherAnniversaryCard']>>) => {
        if (saving) return false;
        setSaving(true);
        try { await updateTheme({ launcherAnniversaryCard: { ...config, ...patch } }); return true; }
        catch { addToast('小卡设置未能保存，请再试一次', 'error'); return false; }
        finally { setSaving(false); }
    };
    const picker = usePhotoPicker(image => void save({ image }));
    const choose = async (anniversaryId: string) => { if (await save({ anniversaryId })) setOpened(false); };
    return <section className="tc-widget-page">
        <h2 className="tc-section">桌面上的纪念日</h2>
        {theme.launcherAnniversaryVisible === false && <p className="tc-empty">小卡未显示。长按桌面可以添加小组件，添加后保留这里的设置。</p>}
        <div className="tc-widget-setting">
            <div className="tc-widget-stage" data-classic={config.style === 'classic' && !config.image && !selected?.coverImage}>
                <div className="tc-widget-proof" data-compact="true"><ContractDesktopCard events={events} config={config} today={today} /></div>
            </div>
            <div className="tc-actions">
                <button aria-pressed={config.style !== 'classic'} disabled={saving} onClick={() => void save({ style: 'paper' })}>手账</button>
                <button aria-pressed={config.style === 'classic'} disabled={saving} onClick={() => void save({ style: 'classic' })}>经典</button>
                <button aria-pressed={!!config.showAvatars} disabled={saving} onClick={() => void save({ showAvatars: !config.showAvatars })}>双人头像</button>
                <button disabled={picker.reading || saving} onClick={picker.open}>{config.image ? '更换配图' : '选择配图'}</button>
                {config.image && <button disabled={saving} onClick={() => void save({ image: '' })}>移除配图</button>}
                {picker.input}
            </div>
            <div className="tc-picker">
                <button className="tc-picker-toggle" aria-controls="tc-card-options" aria-expanded={opened} disabled={saving} onClick={() => setOpened(!opened)}>
                    <span className="tc-picker-label"><strong>纪念日小卡</strong><small>{!current ? '自动选择最近的纪念日' : selected?.title || '原纪念日已删除'}</small></span>
                    <span className="tc-picker-action">选择纪念日 <CaretDown size={14} weight="bold" className={opened ? 'is-open' : ''} /></span>
                </button>
                {opened && <div id="tc-card-options" role="group" aria-label="选择纪念日" className="tc-picker-list">
                    <button aria-pressed={!current} disabled={saving} onClick={() => void choose('')}>自动选择最近的纪念日</button>
                    <AnniversaryChoices events={events}>{event => <button key={event.id} aria-pressed={current === event.id} disabled={saving} onClick={() => void choose(event.id)}>
                        <span>{event.title}</span>{current === event.id && <Check size={15} weight="bold" />}
                    </button>}</AnniversaryChoices>
                </div>}
            </div>
        </div>
    </section>;
}
