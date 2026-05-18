'use client';

import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import type { GalleryItem } from '@/types';
import { isPresetCase } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { requestGenerate, getTaskStatus } from '@/lib/api';
import { resolveDisplayName } from '@/data/presetCases';
import type { TaskItem } from '@/types';

interface Props { item: GalleryItem; onFlyStart?: (cardRect: DOMRect, cardId: string) => void; }

export default function SceneCard({ item, onFlyStart }: Props) {
  const [imgLoaded, setImgLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const [imgSrc, setImgSrc] = useState(item.coverUrl);

  useEffect(() => { setImgLoaded(false); setImgSrc(item.coverUrl); }, [item.coverUrl]);

  // Handle cached images where onLoad fires before React binds the handler
  useEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setImgLoaded(true);
    }
  }, [imgSrc]);
  const [imgFailed, setImgFailed] = useState(false);
  const isAnimating = useAppStore((s) => s.isAnimating);
  const avatarImage = useAppStore((s) => s.avatarImage);
  const addTask = useAppStore((s) => s.addTask);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setPreviewWork = useAppStore((s) => s.setPreviewWork);
  const setSceneInput = useAppStore((s) => s.setSceneInput);
  const removeWork = useAppStore((s) => s.removeWork);
  const setDrawerOpen = useAppStore((s) => s.setDrawerOpen);

  const handleGo = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isAnimating) return;
    if (!avatarImage.uploadedUrl) {
      const { loadAvatars } = await import('@/lib/storage');
      const saved = loadAvatars();
      if (saved.length > 0) { useAppStore.getState().setDrawerDefaultTab('avatar'); setDrawerOpen(true); }
      else { alert('请先在输入框左侧上传形象照'); }
      return;
    }
    const cardEl = (e.currentTarget as HTMLElement).closest('.scene-card') as HTMLDivElement;
    if (!cardEl || !onFlyStart) return;
    const rect = cardEl.getBoundingClientRect();
    onFlyStart(rect, item.id);

    const sceneText = item.sceneText;
    const promptText = isPresetCase(item) ? item.promptText : undefined;
    const displayId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    addTask({ id: displayId, sceneText, avatarUrl: avatarImage.uploadedUrl, status: 'queued', resultUrl: null, progress: 0, message: '排队中...', createdAt: Date.now() });
    setActiveTab('mine');

    try {
      const { taskId } = await requestGenerate({ sceneText, avatarUrl: avatarImage.uploadedUrl, ratio: '3:4', weddingStyle: null, promptText });
      console.log('[handleGo] API returned taskId:', taskId);
      useAppStore.getState().updateTask(displayId, { id: taskId });
      pollCardTask(taskId);
    } catch (err: unknown) {
      console.error('[handleGo] API error:', err);
      const errData = err as { error?: string; message?: string };
      useAppStore.getState().completeTask(displayId);
      alert(errData.message || '生成请求失败，请重试');
    }
  };

  const pollCardTask = (taskId: string) => {
    let stopped = false;
    const poll = async () => {
      if (stopped) return;
      try {
        const store = useAppStore.getState();
        const status = await getTaskStatus(taskId);
        if (stopped) return;
        store.updateTask(taskId, { status: status.status, resultUrl: status.resultUrl, progress: status.progress, message: status.message });
        if (status.status === 'completed' && status.resultUrl) {
          stopped = true;
          const task = store.taskQueue.find((t) => t.id === taskId);
          const work = { id: `work_${taskId}`, sceneText: task?.sceneText || '', coverUrl: status.resultUrl, avatarUrl: null, ratio: '3:4' as const, createdAt: Date.now() };
          console.log('[pollCard] COMPLETED — adding work:', work.coverUrl);
          store.addWork(work);
          store.completeTask(taskId);
          store.setActiveTab('mine');
          store.setPreviewWork(work);
          return;
        }
        if (status.status === 'failed') { stopped = true; return; }
        if (status.status === 'cancelled') { stopped = true; store.completeTask(taskId); return; }
        if (!stopped) setTimeout(poll, 2000);
      } catch (e) { console.error('[pollCard] error:', e); if (!stopped) setTimeout(poll, 3000); }
    };
    setTimeout(poll, 1500);
  };

  const sceneName: string = isPresetCase(item) ? item.sceneName : resolveDisplayName(item.sceneText);

  return (
    <motion.div
      whileHover={{ y: -4, boxShadow: '0 12px 32px rgba(0,0,0,0.08)' }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="scene-card relative rounded-xl overflow-hidden bg-[#f5f5f7] cursor-pointer group [&_button]:cursor-pointer"
      style={{ aspectRatio: '3/4' }}
      onClick={() => { setPreviewWork(item); }}
    >
      {/* Delete button — only for WorkItems */}
      {!isPresetCase(item) && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); if (confirm('确定删除这张出片？')) removeWork(item.id); }}
          className="absolute top-2 right-2 z-10 w-8 h-8 rounded-full bg-black/40 hover:bg-red-500 flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all duration-200"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      )}
      <div className="absolute inset-0">
        {!imgFailed ? (
          <>
            {!imgLoaded && <div className="absolute inset-0 bg-[#e8e8ed] animate-pulse" />}
            <img ref={imgRef} src={imgSrc} alt={sceneName} loading="lazy" decoding="async"
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
              onLoad={() => setImgLoaded(true)} onError={() => setImgFailed(true)} />
          </>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#e8e8ed] to-[#d2d2d7] flex items-center justify-center">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#afafb2" strokeWidth="1.2">
              <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
            </svg>
          </div>
        )}
      </div>

      <div className="absolute bottom-0 inset-x-0 h-[64px] md:h-[50px] bg-white flex flex-col md:flex-row md:items-center md:justify-between px-3 py-2 md:py-1.5">
        <span className="text-[13px] md:text-[14px] text-[#1d1d1f] truncate leading-tight font-medium">
          {sceneName}
        </span>
        <button type="button" onClick={handleGo} disabled={isAnimating}
          className="text-[12px] md:text-[14px] font-semibold whitespace-nowrap leading-tight rounded-lg px-2 py-1 md:px-3 md:py-1.5 transition-all duration-200 mt-1.5 md:mt-0 w-full md:w-auto text-center text-[#0071e3] bg-[#e8f0fe] hover:bg-[#d0e2fd] cursor-pointer">
          去出片
        </button>
      </div>
    </motion.div>
  );
}
