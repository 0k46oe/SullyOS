import React from 'react';
import type { Anniversary, OSTheme } from '../../types';
import { useOS } from '../../context/OSContext';
import { ANNIVERSARY_CARD_HEIGHT, featuredAnniversary } from '../../utils/timeContract';
import TokenImg from '../os/TokenImg';
import '../launcher/widgets/AnniversaryWidget.css';

export default function ContractDesktopCard({ events, today, config, editing, onOpen }: {
    events: Anniversary[];
    today: string;
    config: OSTheme['launcherAnniversaryCard'];
    editing?: boolean;
    onOpen?: (record?: Anniversary) => void;
}) {
    const { characters, userProfile } = useOS();
    const featured = featuredAnniversary(events, today, config?.anniversaryId);
    const record = featured?.record;
    const image = config?.image || record?.coverImage;
    const classic = !image && config?.style === 'classic';
    const role = characters.find(character => character.id === record?.charId);
    const pair = config?.showAvatars && role;
    const userAvatar = (role && userProfile.perCharAvatars?.[role.id]) || userProfile.avatar;
    const count = featured ? String(Math.abs(featured.days)).padStart(2, '0') : '';
    return <button type="button" data-launcher-item={onOpen ? 'anniversary' : undefined} data-launcher-kind={onOpen ? 'anniversary' : undefined}
        className={`${image ? 'anniversary-photo' : classic ? 'anniversary-classic' : 'anniversary-paper'} anniversary-compact relative w-full shrink-0 ${pair ? 'has-pair' : ''} ${editing ? 'launcher-edit-item' : ''}`}
        style={{ height: ANNIVERSARY_CARD_HEIGHT, touchAction: onOpen ? 'none' : undefined }}
        onClick={onOpen && (() => { if (!editing) onOpen(record); })}>
        {image ? <TokenImg value={image} alt="" className="anniversary-photo-image" /> : !classic && <span className="anniversary-tape" aria-hidden="true" />}
        {pair && <span className="anniversary-pair" aria-hidden="true">
            <span className="anniversary-avatar">{userAvatar ? <TokenImg value={userAvatar} alt="" /> : (userProfile.name || '我').slice(0, 1)}</span>
            <span className="anniversary-pair-star">✦</span>
            <span className="anniversary-avatar">{role.avatar ? <TokenImg value={role.avatar} alt="" /> : role.name.slice(0, 1)}</span>
        </span>}
        {featured && record ? <>
            <span className="anniversary-figures">
                {featured.days === 0 ? <span className="anniversary-today">{featured.label}</span> : <>
                    <span className="sr-only">{featured.label}</span>
                    <span aria-hidden className={`anniversary-counter ${count.length > 3 ? 'anniversary-many-digits' : ''}`}>{count}</span>
                    <span aria-hidden className="anniversary-unit">{featured.state === 'future' ? '天后' : featured.state === 'past' ? '天前' : '天'}</span>
                </>}
            </span>
            <span className="anniversary-caption"><span className="sully-widget-title">{record.title}</span><time className="sully-widget-time" dateTime={featured.date}>{featured.date.replaceAll('-', '.')}</time></span>
        </> : <span className="anniversary-caption">
            <span className="sully-widget-title">纪念日</span>
            <span className="anniversary-unit">{config?.anniversaryId ? '纪念日已删除，点此重选' : '还没有纪念日，点此查看'}</span>
        </span>}
    </button>;
}
