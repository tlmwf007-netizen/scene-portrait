'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import TabBar from './TabBar';
import SceneCard from './SceneCard';
import { useAppStore } from '@/store/useAppStore';
import { presetCases } from '@/data/presetCases';
import { cancelGeneration, requestGenerate, getTaskStatus } from '@/lib/api';
import type { GalleryItem } from '@/types';

interface Props { onFlyStart?: (cardRect: DOMRect, cardId: string) => void; }

function EmptyMine() {
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#afafb2" strokeWidth="1.2" className="mb-4">
        <rect x="2" y="2" width="20" height="20" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="22 16 16 10 5 22" />
      </svg>
      <p className="text-[15px] text-[#86868b] mb-1">还没有出片作品</p>
      <p className="text-[13px] text-[#afafb2] mb-5">输入场景开始你的第一张AI写真</p>
      <button type="button" onClick={() => { setActiveTab('travel'); document.querySelector('section')?.scrollIntoView({ behavior: 'smooth' }); }}
        className="px-5 py-2 rounded-xl border border-[#d2d2d7] text-[13px] text-[#1d1d1f] hover:bg-[#1d1d1f] hover:text-white hover:border-[#1d1d1f] transition-all duration-200">
        去试试
      </button>
    </div>
  );
}

export default function GallerySection({ onFlyStart }: Props) {
  const activeTab = useAppStore((s) => s.activeTab);
  const myWorks = useAppStore((s) => s.myWorks);
  const taskQueue = useAppStore((s) => s.taskQueue);
  const [tabSticky, setTabSticky] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => {
      const el = sectionRef.current;
      if (!el) return;
      // TabBar is sticky when section top has scrolled past viewport top
      setTabSticky(el.getBoundingClientRect().top <= 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const activeTasks = taskQueue.filter((t) => t.status === 'queued' || t.status === 'prompting' || t.status === 'generating' || t.status === 'failed');

  const items: GalleryItem[] = (() => {
    if (activeTab === 'mine') return myWorks;
    if (!activeTab || activeTab === 'all') return presetCases;
    return presetCases.filter((c) => c.category === activeTab);
  })();

  // For "mine" tab, prepend generating task placeholders to the grid
  const displayItems: (GalleryItem | { _task: true; id: string; message: string; progress: number; status: string; sceneText: string; avatarUrl: string | null })[] =
    activeTab === 'mine'
      ? [...activeTasks.map((t) => ({ _task: true as const, id: t.id, message: t.message, progress: t.progress, status: t.status, sceneText: t.sceneText, avatarUrl: t.avatarUrl })), ...items]
      : items;

  const isEmpty = activeTab === 'mine' && items.length === 0 && activeTasks.length === 0;

  const handleRetry = async (taskId: string, sceneText: string, avatarUrl: string | null) => {
    const store = useAppStore.getState();
    if (!avatarUrl) {
      alert('请先上传形象照');
      return;
    }
    // Mark old task as retrying
    store.updateTask(taskId, { status: 'queued', progress: 0, message: '排队中...' });
    try {
      const { taskId: newId } = await requestGenerate({ sceneText, avatarUrl, ratio: '3:4', weddingStyle: null });
      store.updateTask(taskId, { id: newId });
      // Start polling
      pollRetryTask(taskId, newId);
    } catch {
      store.updateTask(taskId, { status: 'failed', message: '重试失败' });
    }
  };

  const pollRetryTask = (displayId: string, realTaskId: string) => {
    let stopped = false;
    const poll = async () => {
      if (stopped) return;
      try {
        const store = useAppStore.getState();
        const status = await getTaskStatus(realTaskId);
        if (stopped) return;
        store.updateTask(displayId, { id: realTaskId, status: status.status, resultUrl: status.resultUrl, progress: status.progress, message: status.message });
        if (status.status === 'completed' && status.resultUrl) {
          stopped = true;
          const task = store.taskQueue.find((t) => t.id === realTaskId);
          const work = { id: `work_${realTaskId}`, sceneText: task?.sceneText || '', coverUrl: status.resultUrl, avatarUrl: null, ratio: '3:4' as const, createdAt: Date.now() };
          store.addWork(work);
          store.completeTask(realTaskId);
          return;
        }
        if (status.status === 'failed' || status.status === 'cancelled') { stopped = true; return; }
        if (!stopped) setTimeout(poll, 2000);
      } catch { if (!stopped) setTimeout(poll, 3000); }
    };
    setTimeout(poll, 1500);
  };

  return (
    <section ref={sectionRef} className="border-t border-black/5 pt-1 md:pt-10 pb-16 md:pb-20 overflow-visible md:-mt-5" style={{ background: '#F7F7FF' }}>
      <div className="max-w-[1200px] mx-auto px-3 md:px-10">
        <div className={`sticky top-0 z-30 -mx-3 px-3 md:mx-0 md:px-0 transition-colors duration-300
          ${tabSticky ? 'bg-white/70 backdrop-blur-[26px]' : 'bg-transparent'}
          md:bg-transparent md:backdrop-blur-none`}>
          <TabBar />
        </div>

        <div className="mt-3 md:mt-4">
          {isEmpty ? <EmptyMine /> : (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}
              className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
              {displayItems.map((item) => {
                if ('_task' in item && item._task) {
                  return (
                    <div key={item.id} className="relative rounded-xl overflow-hidden group"
                      style={{ aspectRatio: '3/4' }}>
                      {/* Image area — dark orb effect while generating, gray placeholder when failed */}
                      {item.status === 'failed' ? (
                        <div className="absolute top-0 inset-x-0 bottom-[64px] md:bottom-[50px] bg-gradient-to-br from-[#e8e8ed] to-[#d2d2d7] flex items-center justify-center">
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#afafb2" strokeWidth="1.2">
                            <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
                          </svg>
                        </div>
                      ) : (
                        <>
                          <div className="absolute inset-0 bg-[#06060b] overflow-hidden">
                            {/* Floating orbs — faster */}
                            <div className="absolute w-[200%] h-[200%] -top-1/2 -left-1/2">
                              <div className="absolute w-[120%] h-[120%] rounded-full bg-[#0071e3] opacity-[0.08] blur-[120px] animate-orb"
                                style={{ top: '-20%', right: '-10%', animationDuration: '10s' }} />
                              <div className="absolute w-[90%] h-[90%] rounded-full bg-[#5e5ce6] opacity-[0.08] blur-[100px] animate-orb--slow"
                                style={{ bottom: '-15%', left: '-10%', animationDuration: '12s' }} />
                              <div className="absolute w-[60%] h-[60%] rounded-full bg-[#30d158] opacity-[0.08] blur-[90px] animate-orb--slow"
                                style={{ top: '30%', left: '40%', animationDuration: '13s' }} />
                              <div className="absolute w-[50%] h-[50%] rounded-full bg-[#ff375f] opacity-[0.08] blur-[90px] animate-orb"
                                style={{ top: '10%', left: '10%', animationDuration: '14s' }} />
                              <div className="absolute w-[40%] h-[40%] rounded-full bg-[#0071e3] opacity-[0.08] blur-[80px] animate-orb--slow"
                                style={{ bottom: '20%', right: '15%', animationDuration: '11s' }} />
                              {/* Central glow */}
                              <div className="absolute w-[70%] h-[50%] rounded-full bg-gradient-to-r from-[#0071e3]/12 via-[#5e5ce6]/12 to-[#0071e3]/12 blur-[90px]"
                                style={{ top: '45%', left: '50%', marginLeft: '-35%', marginTop: '-20%' }} />
                            </div>
                            {/* Grid */}
                            <div className="absolute inset-0 opacity-[0.02]"
                              style={{
                                backgroundImage: 'linear-gradient(rgba(255,255,255,0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.25) 1px, transparent 1px)',
                                backgroundSize: '40px 40px',
                                maskImage: 'radial-gradient(ellipse 80% 70% at 50% 50%, black 30%, transparent 80%)',
                                WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 50%, black 30%, transparent 80%)',
                              }} />
                            {/* Vignette */}
                            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(6,6,11,0.5)_100%)]" />
                          </div>
                          {/* Status indicator — text centered in the dark area above the bar */}
                          <div className="absolute top-0 inset-x-0 bottom-[64px] md:bottom-[50px] flex items-center justify-center pointer-events-none">
                            <span className="text-white/25 text-sm font-medium tracking-wider">正在生成中</span>
                          </div>
                        </>
                      )}
                      {/* Stop / Delete button */}
                      {item.status === 'failed' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            useAppStore.getState().completeTask(item.id);
                          }}
                          className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-black/20 hover:bg-red-500/60 flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all duration-200"
                          title="删除"
                        >
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!confirm('确定停止生成吗？')) return;
                            cancelGeneration(item.id).catch(() => {});
                            useAppStore.getState().completeTask(item.id);
                          }}
                          className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-white/10 hover:bg-red-500/60 flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all duration-200"
                          title="停止生成"
                        >
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="white">
                            <rect x="4" y="4" width="16" height="16" rx="2" />
                          </svg>
                        </button>
                      )}
                      {/* Bottom bar — matches SceneCard mobile layout */}
                      <div className="absolute bottom-0 inset-x-0 h-[64px] md:h-[50px] bg-white flex flex-col md:flex-row md:items-center md:justify-between px-3 py-2 md:py-1.5">
                        <span className="text-[13px] md:text-[14px] text-[#1d1d1f] truncate font-medium leading-tight">{item.message || '正在出片中...'}</span>
                        {item.status === 'failed' ? (
                          <button type="button" onClick={() => handleRetry(item.id, item.sceneText, item.avatarUrl)}
                            className="text-[12px] text-red-400 font-medium mt-1.5 md:mt-0 hover:text-red-500 transition-colors cursor-pointer">
                            点击重试
                          </button>
                        ) : (
                        <div className="flex items-center gap-1.5 mt-1.5 md:mt-0 w-full md:w-auto py-1.5 min-h-[24px]">
                          <div className="flex-1 h-1.5 bg-[#e8e8ed] rounded-full overflow-hidden">
                            <div className="h-full bg-[#0071e3] rounded-full transition-all duration-700 ease-out"
                              style={{ width: `${item.progress}%` }} />
                          </div>
                          <span className="text-[11px] text-[#86868b] font-medium tabular-nums">{item.progress}%</span>
                        </div>
                        )}
                      </div>
                    </div>
                  );
                }
                return <SceneCard key={item.id} item={item as GalleryItem} onFlyStart={onFlyStart} />;
              })}
            </motion.div>
          )}
        </div>

        <p className="text-center text-[11px] text-[#afafb2] mt-8 md:mt-10">生成结果将保存 7 天，到期自动清理</p>
      </div>
    </section>
  );
}
