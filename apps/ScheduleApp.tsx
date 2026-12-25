


import React, { useState, useEffect, useMemo } from 'react';
import { useOS } from '../context/OSContext';
import { DB } from '../utils/db';
import { Task, Anniversary, CharacterProfile } from '../types';
import Modal from '../components/os/Modal';
import { ContextBuilder } from '../utils/context';
import { safeResponseJson } from '../utils/safeApi';
import { injectMemoryPalace } from '../utils/memoryPalace/pipeline';
import { CharacterGroupFilterBar, filterCharactersByGroup, GROUP_FILTER_ALL } from '../components/character/CharacterGroupFilter';
import { getCalendarDayDifference, getLocalDateKey } from '../utils/localDate';
import { useLocalDateKey } from '../hooks/useLocalDateKey';
import { trackEvent } from '../utils/analytics';
import TokenImg from '../components/os/TokenImg';
import { CaretLeft, Check, Palette, Plus, Trash } from '@phosphor-icons/react';
import { useAppShortcut } from '../utils/appShortcutLaunch';
import { useLocalBackHandler } from '../hooks/useLocalBackHandler';
import { AppID as ShortcutAppID } from '../types';
import { featuredAnniversary, isPersonalTodo, notifyTimeContractChanged, resolveTimeContractTheme, TIME_CONTRACT_THEMES } from '../utils/timeContract';
import TimeContractCalendar from '../components/schedule/TimeContractCalendar';
import { splitInlineThinking } from '../utils/assistantThinking';
import './ScheduleApp.css';

type ScheduleTab = 'quest' | 'server_events' | 'calendar';

const ScheduleApp: React.FC = () => {
    const { closeApp, characters, activeCharacterId, apiConfig, addToast, userProfile, characterGroups, theme: osTheme } = useOS();
    const localDateKey = useLocalDateKey();
    const [tasks, setTasks] = useState<Task[]>([]);
    const [anniversaries, setAnniversaries] = useState<Anniversary[]>([]);
    const [activeTab, setActiveTab] = useState<ScheduleTab>('server_events');
    const [focusedEntry, setFocusedEntry] = useState<string>();
    useAppShortcut(ShortcutAppID.Schedule, intent => {
        const tab = intent.entryId === 'server_events' ? 'server_events' : 'quest';
        setActiveTab(tab);
        setFocusedEntry(intent.resourceId ? `tc-${tab}-${intent.resourceId}` : undefined);
    });
    useLocalBackHandler(() => { setActiveTab('server_events'); return true; }, 20, activeTab === 'calendar');
    useEffect(() => {
        if (!focusedEntry) return;
        document.getElementById(focusedEntry)?.scrollIntoView?.({ block: 'nearest' });
    }, [focusedEntry, activeTab, tasks, anniversaries]);
    
    // Processing State for feedback
    const [processingTaskIds, setProcessingTaskIds] = useState<Set<string>>(new Set());

    // Theme State
    const [currentThemeMode, setCurrentThemeMode] = useState(resolveTimeContractTheme);

    // Add Modal States
    const [showTaskModal, setShowTaskModal] = useState(false);
    const [showAnniModal, setShowAnniModal] = useState(false);

    // Forms
    const [newTaskTitle, setNewTaskTitle] = useState('');
    const [newTaskSupervisor, setNewTaskSupervisor] = useState<string>(activeCharacterId || '');
    const [supervisorGroupId, setSupervisorGroupId] = useState<string>(GROUP_FILTER_ALL); // 选监督人的分组筛选

    const [newAnniTitle, setNewAnniTitle] = useState('');
    const [newAnniDate, setNewAnniDate] = useState('');
    const [newAnniChar, setNewAnniChar] = useState<string>(activeCharacterId || '');
    const [anniCharGroupId, setAnniCharGroupId] = useState<string>(GROUP_FILTER_ALL); // 纪念日关联对象的分组筛选

    useEffect(() => {
        loadData();
    }, []);

    const toggleTheme = () => {
        const nextIndex = (TIME_CONTRACT_THEMES.indexOf(currentThemeMode) + 1) % TIME_CONTRACT_THEMES.length;
        const nextMode = TIME_CONTRACT_THEMES[nextIndex];
        setCurrentThemeMode(nextMode);
        localStorage.setItem('schedule_app_theme', nextMode);
        notifyTimeContractChanged();
        trackEvent('切换日程界面主题', { theme: nextMode });
    };

    const loadData = async () => {
        const [t, a] = await Promise.all([DB.getAllTasks(), DB.getAllAnniversaries()]);
        setTasks(t.filter(task => !isPersonalTodo(task)).sort((a, b) => b.createdAt - a.createdAt));
        setAnniversaries(a.sort((a, b) => a.date.localeCompare(b.date)));
    };

    // --- AI Logic ---

    const generateTaskReward = async (task: Task) => {

        const supervisor = characters.find(c => c.id === task.supervisorId);
        if (!supervisor || !apiConfig.apiKey) {
            addToast('任务已完成', 'success');
            return;
        }

        // FEEDBACK: Show loading state immediately
        // Note: The caller handles setting processingTaskIds, but we can also add a toast
        addToast(`${supervisor.name} 正在确认你的成果...`, 'info');

        try {
            // 1. Build Persona Context
            // RESTORED: Full context
            await injectMemoryPalace(supervisor, undefined, task.title);
            const characterContextInput = { char: supervisor, user: userProfile };


            const userPrompt = `
### 场景：任务完成 (Task Completed)
用户 (${userProfile.name}) 刚刚在现实生活中完成了一个任务/契约： "${task.title}"。
你是监督人。

### 任务
请根据你的人设，对用户完成任务这一行为做出反应。
- 如果你是严厉的：勉强认可，或者催促下一个。
- 如果你是温柔的：给予温暖的夸奖。
- 如果你是傲娇的：别扭地表示一下。
- **关键**：不要问我用什么语气，**你自己**根据你的人设决定。

**输出要求**:
- 仅输出一句话（类似气泡通知）。
- **必须使用用户常用语言**。
- 不要有引号。`;

            // 2. Separate System and User roles
            const messages = [
                { role: "system", content: '' },
                { role: "user", content: userPrompt }
            ];

            const response = await fetch(`${apiConfig.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiConfig.apiKey}` },
                body: JSON.stringify({
                    model: apiConfig.model,
                    messages: (await ContextBuilder.buildCharacterRequest(characterContextInput, messages)),
                    temperature: 0.9, 
                    max_tokens: 8000 
                }),
                __sullyMeta: {
                    appId: 'schedule',
                    appName: '日程表',
                    charId: supervisor.id,
                    charName: supervisor.name,
                    purpose: '待办完成反馈',
                },
            } as RequestInit);

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`API Error ${response.status}: ${errorText.slice(0, 100)}`);
            }

            const data = await safeResponseJson(response);
            
            // Extract content, handling potential reasoning_content or empty standard content
            let text = data.choices?.[0]?.message?.content?.trim();
            if (!text && data.choices?.[0]?.message?.reasoning_content) {
                // If standard content is empty but model "thought" about it, try to use thought or fallback
                console.warn("AI returned empty content but has reasoning.");
            }
            
            if (text) {
                text = text.replace(/^["']|["']$/g, '');
                addToast(`${supervisor.name}: ${text}`, 'success');
                // Inject into Chat Memory (Localized & Personalized)
                await DB.saveMessage({
                    charId: supervisor.id,
                    role: 'system',
                    type: 'text',
                    content: `[系统: ${userProfile.name} 完成了任务 "${task.title}"。${supervisor.name} 评价道: "${text}"]`
                });
            } else {
                console.warn("AI returned empty content", data);
                addToast('任务完成 (AI 未返回评价)', 'success');
            }

        } catch (e: any) {
            console.error("Task Reward Error:", e);
            addToast(`评价生成失败: ${e.message}`, 'error');
        }
    };

    const generateAnniversaryThought = async (anni: Anniversary) => {

        const char = characters.find(c => c.id === anni.charId);
        if (!char || !apiConfig.apiKey) return;

        // Check cache (24h)
        if (anni.aiThought && anni.lastThoughtGeneratedAt && (Date.now() - anni.lastThoughtGeneratedAt < 24 * 60 * 60 * 1000)) {
            return;
        }

        // FEEDBACK: Show loading state if explicit call
        if (Date.now() - (anni.lastThoughtGeneratedAt || 0) > 10000) {
             addToast(`${char.name} 正在查阅日历...`, 'info');
        }

        const daysDiff = getCalendarDayDifference(getLocalDateKey(), anni.date) ?? 0;
        const dayText = daysDiff > 0 ? `还有 ${daysDiff} 天` : (daysDiff === 0 ? '就是今天!' : `已经过去 ${Math.abs(daysDiff)} 天了`);

        // RESTORED: Full context
        await injectMemoryPalace(char, undefined, anni.title);
        const characterContextInput = { char, user: userProfile };


        const userPrompt = `
### 场景：纪念日提醒
事件: "${anni.title}"
时间状态: ${dayText}

### 任务
请根据你的人设，针对这个日期发表一句简短的感想。
**输出要求**:
- 仅输出一句话。
- **必须使用用户常用语言**。`;

        const messages = [
            { role: "system", content: '' },
            { role: "user", content: userPrompt }
        ];

        try {
            const response = await fetch(`${apiConfig.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiConfig.apiKey}` },
                body: JSON.stringify({
                    model: apiConfig.model,
                    messages: (await ContextBuilder.buildCharacterRequest(characterContextInput, messages)),
                    temperature: 0.8,
                    max_tokens: 8000
                }),
                __sullyMeta: {
                    appId: 'schedule',
                    appName: '日程表',
                    charId: char.id,
                    charName: char.name,
                    purpose: '纪念日感想生成',
                },
            } as RequestInit);

            if (!response.ok) {
                 const errorText = await response.text();
                 throw new Error(`API Error ${response.status}: ${errorText.slice(0, 50)}`);
            }

            const data = await safeResponseJson(response);
            const text = data.choices?.[0]?.message?.content?.trim().replace(/^["']|["']$/g, '');
            
            if (text) {
                const updatedAnni = { ...anni, aiThought: text, lastThoughtGeneratedAt: Date.now() };
                await DB.saveAnniversary(updatedAnni);
                setAnniversaries(prev => prev.map(a => a.id === anni.id ? updatedAnni : a));
            } else {
                console.warn("AI returned empty thought", data);
            }
        } catch (e: any) { 
            console.error("Anniversary Thought Error:", e);
            // No toast for background update failure to avoid annoyance
        }
    };

    // --- Actions ---

    const handleAddTask = async () => {
        if (!newTaskTitle.trim()) return;
        const task: Task = {
            id: `task-${Date.now()}`,
            title: newTaskTitle,
            supervisorId: newTaskSupervisor || characters[0]?.id || '',
            pactKind: 'goal',
            tone: 'gentle', // Deprecated but kept for type compatibility
            isCompleted: false,
            createdAt: Date.now()
        };
        await DB.saveTask(task);
        notifyTimeContractChanged();
        setTasks(prev => [task, ...prev]);
        setShowTaskModal(false);
        setNewTaskTitle('');
    };

    const handleToggleTask = async (task: Task) => {
        const updated = { ...task, isCompleted: !task.isCompleted, completedAt: !task.isCompleted ? Date.now() : undefined };
        await DB.saveTask(updated);
        notifyTimeContractChanged();
        setTasks(prev => prev.map(t => t.id === task.id ? updated : t));
        
        if (updated.isCompleted) {
            // Start Visual Loading State on the Item
            setProcessingTaskIds(prev => new Set(prev).add(task.id));
            try {
                await generateTaskReward(updated);
            } finally {
                // End Visual Loading State
                setProcessingTaskIds(prev => {
                    const next = new Set(prev);
                    next.delete(task.id);
                    return next;
                });
            }
        }
    };

    const handleDeleteTask = async (id: string) => {
        await DB.deleteTask(id);
        notifyTimeContractChanged();
        setTasks(prev => prev.filter(t => t.id !== id));
    };

    const handleAddAnni = async () => {
        if (!newAnniTitle.trim() || !newAnniDate) return;
        const anni: Anniversary = {
            id: `anni-${Date.now()}`,
            title: newAnniTitle,
            date: newAnniDate,
            charId: newAnniChar || characters[0]?.id
        };
        await DB.saveAnniversary(anni);
        notifyTimeContractChanged();
        setAnniversaries(prev => [...prev, anni].sort((a, b) => a.date.localeCompare(b.date)));
        setShowAnniModal(false);
        setNewAnniTitle('');
        setNewAnniDate('');
        
        // Remove immediate trigger to avoid double calls (useEffect will handle if it's upcoming)
    };

    const handleDeleteAnni = async (id: string) => {
        await DB.deleteAnniversary(id);
        notifyTimeContractChanged();
        setAnniversaries(prev => prev.filter(a => a.id !== id));
    };

    // --- Render Helpers ---

    const getDaysUntil = (dateStr: string) => {
        return getCalendarDayDifference(localDateKey, dateStr) ?? Number.POSITIVE_INFINITY;
    };

    const upcomingAnni = useMemo(() => {
        return anniversaries.filter(a => getDaysUntil(a.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0];
    }, [anniversaries, localDateKey]);

    // Trigger thoughts for upcoming anniversary on load
    useEffect(() => {
        if (upcomingAnni) {
            generateAnniversaryThought(upcomingAnni);
        }
    }, [upcomingAnni]);

    const isDark = currentThemeMode === 'cyber' || (currentThemeMode === 'system' && osTheme.darkMode);
    const activeTasks = tasks.filter(task => !task.isCompleted);
    const completedTasks = tasks.filter(task => task.isCompleted);
    const feature = useMemo(() => featuredAnniversary(anniversaries, localDateKey), [anniversaries, localDateKey]);
    const coverRecord = feature?.record;
    const coverCharacter = characters.find(character => character.id === coverRecord?.charId);
    const coverUserAvatar = (coverCharacter && userProfile.perCharAvatars?.[coverCharacter.id]) || userProfile.avatar;
    const coverThought = splitInlineThinking(coverRecord?.aiThought || '').content.trim();
    const changeTab = (tab: ScheduleTab) => {
        setFocusedEntry(undefined);
        setActiveTab(tab);
        trackEvent('切换日程标签页', { tab });
    };
    const openEditor = () => {
        if (activeTab === 'quest') setShowTaskModal(true);
        else setShowAnniModal(true);
        trackEvent('打开新建条目弹窗', { kind: activeTab });
    };

    return (
        <div className="tc-app" data-theme={currentThemeMode} data-dark={isDark}>
            <div className="tc-chrome" data-statusbar-tone={isDark ? 'light' : undefined}>
                <div className="tc-chrome-inner">
                    <header className="tc-nav">
                        <button type="button" className="tc-icon-btn" onClick={closeApp} aria-label="返回桌面"><CaretLeft size={19} weight="bold" /></button>
                        <div className="tc-masthead">
                            <div className="tc-masthead-title">
                                <span className="tc-ornament" aria-hidden="true">✦</span><h1>时光契约</h1><span className="tc-ornament" aria-hidden="true">✦</span>
                            </div>
                            <time dateTime={localDateKey}>{localDateKey}</time>
                        </div>
                        <button type="button" className="tc-icon-btn" onClick={toggleTheme} aria-label="切换主题" title="切换主题"><Palette size={19} /></button>
                    </header>
                    <nav className="tc-tabs" aria-label="时光契约栏目">
                        <button type="button" aria-current={activeTab === 'server_events' ? 'page' : undefined} onClick={() => changeTab('server_events')}>纪念日</button>
                        <button type="button" aria-current={activeTab === 'quest' ? 'page' : undefined} onClick={() => changeTab('quest')}>约定</button>
                        <button type="button" aria-current={activeTab === 'calendar' ? 'page' : undefined} onClick={() => changeTab('calendar')}>月历</button>
                    </nav>
                </div>
            </div>
            <main className="tc-scroll">
                <div className="tc-album"><div className="tc-page">
                    {activeTab === 'calendar' ? <div className="tc-calendar-spread"><TimeContractCalendar paper contractsOnly
                        anniversaries={anniversaries} tasks={tasks} characters={characters} mode={currentThemeMode} dark={isDark}
                        onEntry={entry => {
                            const tab = entry.kind === 'anniversary' ? 'server_events' : 'quest';
                            changeTab(tab);
                            if (entry.id) setFocusedEntry(`tc-${tab}-${entry.id}`);
                        }} /></div> : <>
                    {activeTab === 'server_events' && <section className="tc-cover" aria-label="纪念日封面">
                        <div className="tc-cover-frame">
                            <div className="tc-cover-stage" data-photo="false">
                                <div className="tc-cover-top">
                                    <time className="tc-cover-date" dateTime={coverRecord?.date || localDateKey}>{(coverRecord?.date || localDateKey).replaceAll('-', '.')}</time>
                                    <span className="tc-cover-stamp-group" aria-hidden="true">
                                        <svg className="tc-postmark-waves" viewBox="0 0 38 18" fill="none"><path d="M1 4 Q6 1 11 4 T21 4 T31 4 T37 4 M1 9 Q6 6 11 9 T21 9 T31 9 T37 9 M1 14 Q6 11 11 14 T21 14 T31 14 T37 14" stroke="currentColor" strokeLinecap="round" /></svg>
                                        <span className="tc-stamp-badge"><span className="tc-stamp-star">✦</span><b>{coverRecord ? coverRecord.date.slice(5).replace('-', '.') : '纪念日'}</b></span>
                                    </span>
                                </div>
                                <div className="tc-cover-counter" data-empty={!coverRecord}>
                                    {coverCharacter && <div className="tc-dual-avatars" aria-label={`${userProfile.name}与${coverCharacter.name}`}>
                                        <span>{coverUserAvatar ? <TokenImg value={coverUserAvatar} alt="" /> : userProfile.name.slice(0, 1)}</span>
                                        <i aria-hidden="true">✦</i>
                                        <span>{coverCharacter.avatar ? <TokenImg value={coverCharacter.avatar} alt="" /> : coverCharacter.name.slice(0, 1)}</span>
                                    </div>}
                                    {feature && <div className="tc-cover-today">{feature.days === 0 ? '就是今天' : <>{Math.abs(feature.days)} <small>{feature.days > 0 ? '天后' : '天前'}</small></>}</div>}
                                    <div className="tc-cover-rule" aria-hidden="true">✦</div>
                                    <h2 className="tc-cover-title">{coverRecord?.title || '一起记住的日子'}</h2>
                                </div>
                            </div>
                            {coverThought && <figure className="tc-letter">
                                <blockquote>{coverThought}</blockquote>
                                {coverCharacter && <figcaption>—— {coverCharacter.name}，写给{userProfile.name}</figcaption>}
                            </figure>}
                        </div>
                    </section>}
                    <div className="tc-list-heading">
                        <h2>{activeTab === 'quest' ? '我们立下的约定' : '一起记住的日子'}</h2>
                        <button type="button" className="tc-add" onClick={openEditor}><Plus size={14} weight="bold" />{activeTab === 'quest' ? '立个约' : '记一笔'}</button>
                    </div>
                    {activeTab === 'quest' ? <>
                        <h3 className="tc-section">进行中任务</h3>
                        {!activeTasks.length && <p className="tc-empty">暂无任务</p>}
                        <div className="tc-task-list">
                            {activeTasks.map(task => {
                                const supervisor = characters.find(character => character.id === task.supervisorId);
                                const isProcessing = processingTaskIds.has(task.id);
                                return <article key={task.id} id={`tc-quest-${task.id}`} data-focused={focusedEntry === `tc-quest-${task.id}`} className="tc-row tc-task-layout">
                                    <button type="button" className="tc-complete" aria-label={`完成：${task.title}`} disabled={isProcessing} onClick={() => handleToggleTask(task)}><Check size={13} /></button>
                                    <div className="tc-task-body">
                                        <div className="tc-row-head"><h3>{task.title}</h3><button type="button" className="tc-row-more" aria-label={`删除：${task.title}`} onClick={() => handleDeleteTask(task.id)}><Trash size={15} /></button></div>
                                        <p className="tc-meta">{isProcessing ? '验收中…' : `监督人：${supervisor?.name || '未设置'}`}</p>
                                    </div>
                                </article>;
                            })}
                        </div>
                        {completedTasks.length > 0 && <section className="tc-archive">
                            <h3 className="tc-section">已完成</h3>
                            <div className="tc-task-list">{completedTasks.map(task => <article key={task.id} className="tc-row tc-task-layout is-done">
                                <div className="tc-task-body"><div className="tc-row-head"><h3>{task.title}</h3><button type="button" className="tc-row-more" aria-label={`删除：${task.title}`} onClick={() => handleDeleteTask(task.id)}><Trash size={15} /></button></div></div>
                            </article>)}</div>
                        </section>}
                    </> : <>
                        <div className="tc-keepsakes">
                            {!anniversaries.length && <p className="tc-empty">还没有纪念日。</p>}
                            {anniversaries.map(anniversary => {
                                const days = getDaysUntil(anniversary.date);
                                const dateState = days === 0 ? 'today' : days < 0 ? 'past' : 'future';
                                const name = characters.find(character => character.id === anniversary.charId)?.name;
                                return <article key={anniversary.id} id={`tc-server_events-${anniversary.id}`} data-focused={focusedEntry === `tc-server_events-${anniversary.id}`} className="tc-row">
                                    <time className="tc-margin-date" data-state={dateState} dateTime={anniversary.date}><span>{anniversary.date.slice(5, 7)} 月</span><b>{anniversary.date.slice(8, 10)}</b></time>
                                    <div className="tc-entry">
                                        <div className="tc-row-head"><h3>{anniversary.title}</h3><button type="button" className="tc-row-more" aria-label={`删除：${anniversary.title}`} onClick={() => handleDeleteAnni(anniversary.id)}><Trash size={15} /></button></div>
                                        <p className="tc-meta">{anniversary.date}{name ? ` · ${name}` : ''}</p>
                                    </div>
                                </article>;
                            })}
                        </div>
                        <section className="tc-archive">
                            <h3 className="tc-section">完成履历</h3>
                            <div className="tc-task-list">{[...completedTasks].sort((left, right) => (right.completedAt || 0) - (left.completedAt || 0)).map(task => <article key={task.id} className="tc-row">
                                <h3>{task.title}</h3><p className="tc-meta">{new Date(task.completedAt || 0).toLocaleDateString()} · 任务完成</p>
                            </article>)}</div>
                        </section>
                    </>}
                    </>}
                </div></div>
            </main>

            {/* Task Modal */}
            <Modal isOpen={showTaskModal} title="新建任务" onClose={() => setShowTaskModal(false)} footer={<button onClick={handleAddTask} className="tc-add">确认添加</button>}>
                <div className={`space-y-6 ${currentThemeMode === 'minimal' ? 'p-2' : ''}`}>
                    <input autoFocus value={newTaskTitle} onChange={e => setNewTaskTitle(e.target.value)} placeholder="任务目标 (例如: 背单词)" className="tc-form-field" />
                    
                    <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase mb-2 block tracking-widest">选择监督人</label>
                        {/* 分组筛选（没建分组时不渲染）。Modal 恒为白底，走浅色配色 */}
                        <CharacterGroupFilterBar characters={characters} groups={characterGroups}
                            value={supervisorGroupId} onChange={setSupervisorGroupId} className="mb-2" />
                        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                            {filterCharactersByGroup(characters, characterGroups, supervisorGroupId).map(c => (
                                <button key={c.id} onClick={() => setNewTaskSupervisor(c.id)} className={`flex flex-col items-center gap-2 p-2 rounded-lg border transition-all min-w-[60px] ${newTaskSupervisor === c.id ? `${currentThemeMode === 'minimal' ? 'shadow-[inset_2px_2px_5px_#d1d9e6,inset_-2px_-2px_5px_#ffffff]' : 'border-current'}` : 'border-transparent opacity-50'}`}>
                                    <TokenImg value={c.avatar} className="w-10 h-10 rounded-md object-cover" />
                                    <span className="text-[10px] font-bold whitespace-nowrap text-slate-700">{c.name}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </Modal>

            {/* Anniversary Modal */}
            <Modal isOpen={showAnniModal} title="添加纪念日" onClose={() => setShowAnniModal(false)} footer={<button onClick={handleAddAnni} className="tc-add">保存记录</button>}>
                <div className={`space-y-4 ${currentThemeMode === 'minimal' ? 'p-2' : ''}`}>
                    <input value={newAnniTitle} onChange={e => setNewAnniTitle(e.target.value)} placeholder="事件名称 (例如: 第一次见面)" className="tc-form-field" />
                    <input type="date" value={newAnniDate} onChange={e => setNewAnniDate(e.target.value)} className="tc-form-field" />
                    
                    <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase mb-2 block tracking-widest">关联对象</label>
                        {/* 分组筛选（没建分组时不渲染）。Modal 恒为白底，走浅色配色 */}
                        <CharacterGroupFilterBar characters={characters} groups={characterGroups}
                            value={anniCharGroupId} onChange={setAnniCharGroupId} className="mb-2" />
                        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                            {filterCharactersByGroup(characters, characterGroups, anniCharGroupId).map(c => (
                                <button key={c.id} onClick={() => setNewAnniChar(c.id)} className={`flex flex-col items-center gap-2 p-2 rounded-lg border transition-all min-w-[60px] ${newAnniChar === c.id ? `${currentThemeMode === 'minimal' ? 'shadow-[inset_2px_2px_5px_#d1d9e6,inset_-2px_-2px_5px_#ffffff]' : 'border-current'}` : 'border-transparent opacity-50'}`}>
                                    <TokenImg value={c.avatar} className="w-10 h-10 rounded-md object-cover" />
                                    <span className="text-[10px] font-bold whitespace-nowrap text-slate-700">{c.name}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default ScheduleApp;
