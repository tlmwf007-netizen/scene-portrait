'use client';

import { useRef, useState, memo, useEffect } from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import { useAppStore } from '@/store/useAppStore';
import { MAX_SCENE_LENGTH, MAX_AVATAR_SIZE_MB } from '@/lib/constants';
import { requestGenerate, getTaskStatus, uploadAvatar } from '@/lib/api';

const QUICK_TAGS = [
  '巴厘岛悬崖海滩',
  '京都枫叶寺庙',
  '巴黎左岸咖啡馆',
  '冰岛黑沙滩极光',
  '圣托里尼蓝顶教堂',
  '瑞士阿尔卑斯山间',
  '威尼斯贡多拉码头',
  '埃及金字塔落日',
  '马尔代夫水上木屋',
  '布拉格查理大桥',
];

// Separate component to prevent marquee from restarting when sceneInput changes
const QuickTags = memo(function QuickTags() {
  const trackRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    let offset = 0;
    let raf: number;
    const speed = 30; // pixels per second
    let lastTime = performance.now();

    const animate = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1); // cap at 100ms
      lastTime = now;
      if (!pausedRef.current && el) {
        offset += speed * dt;
        const halfW = el.scrollWidth / 2;
        if (offset >= halfW) offset -= halfW;
        el.style.transform = `translateX(${-offset}px)`;
      }
      raf = requestAnimationFrame(animate);
    };

    const onEnter = () => { pausedRef.current = true; };
    const onLeave = () => { pausedRef.current = false; lastTime = performance.now(); };
    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointerleave', onLeave);

    raf = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div className="mt-4 relative">
      <div className="overflow-hidden" style={{ maskImage: 'linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%)', WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%)' }}>
        <div ref={trackRef} className="flex gap-2" style={{ width: 'max-content', willChange: 'transform' }}>
          {[...QUICK_TAGS, ...QUICK_TAGS].map((tag, i) => (
            <button key={`${tag}-${i}`} type="button" onClick={() => useAppStore.getState().setSceneInput(tag)}
              className="flex-shrink-0 px-4 py-2 rounded-2xl text-[13px] text-white/55 bg-white/[0.08] hover:bg-white/[0.15] hover:text-white/90 transition-colors">
              {tag}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
});

export default function InputBar() {
  const sceneInput = useAppStore((s) => s.sceneInput);
  const setSceneInput = useAppStore((s) => s.setSceneInput);
  const isAnimating = useAppStore((s) => s.isAnimating);
  const setAnimating = useAppStore((s) => s.setAnimating);
  const avatarImage = useAppStore((s) => s.avatarImage);
  const addTask = useAppStore((s) => s.addTask);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setDrawerOpen = useAppStore((s) => s.setDrawerOpen);
  const setAvatarImage = useAppStore((s) => s.setAvatarImage);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) { alert('仅支持图片格式'); return; }
    if (file.size > MAX_AVATAR_SIZE_MB * 1024 * 1024) { alert('图片需≤20MB'); return; }
    const previewUrl = URL.createObjectURL(file);
    setAvatarImage({ file, previewUrl, uploadStatus: 'uploading' });
    try {
      const result = await uploadAvatar(file);
      useAppStore.setState({ avatarImage: { file, previewUrl, uploadStatus: 'success', uploadedUrl: result.url } });
      // Save to avatar history via safe storage
      const { loadAvatars: loadAv, saveAvatars: saveAv } = await import('@/lib/storage');
      const list = loadAv();
      if (!list.some((a) => a.url === result.url)) {
        list.unshift({ url: result.url, createdAt: Date.now() });
        saveAv(list);
      }
    } catch { URL.revokeObjectURL(previewUrl); setAvatarImage({ uploadStatus: 'error' }); }
    e.target.value = '';
  };

  const trimmed = sceneInput.trim();
  const hasAvatar = avatarImage.uploadStatus === 'success' && avatarImage.uploadedUrl;
  const canGenerate = trimmed.length > 0 && !isAnimating;

  const handleGenerate = async () => {
    console.log('[generate] clicked, trimmed:', !!trimmed, 'hasAvatar:', !!hasAvatar, 'isAnimating:', isAnimating);
    if (!trimmed) return;
    if (!hasAvatar) {
      const { loadAvatars } = await import('@/lib/storage');
      const saved = loadAvatars();
      if (saved.length > 0) { setDrawerOpen(true); }
      else { alert('请先在输入框左侧上传形象照'); }
      return;
    }
    if (isAnimating) return;
    setAnimating(true);
    const sceneText = trimmed;
    const displayId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    // Show shimmer immediately
    addTask({ id: displayId, sceneText, avatarUrl: avatarImage.uploadedUrl, status: 'queued', resultUrl: null, progress: 0, message: '排队中...', createdAt: Date.now() });
    setSceneInput('');
    setActiveTab('mine');
    // Scroll to gallery, accounting for sticky TopNav height
    setTimeout(() => {
      const section = document.querySelector('section.border-t');
      if (section) {
        const top = section.getBoundingClientRect().top + window.scrollY - 48;
        window.scrollTo({ top, behavior: 'smooth' });
      }
    }, 200);

    try {
      console.log('[generate] calling API...');
      const { taskId } = await requestGenerate({ sceneText, avatarUrl: avatarImage.uploadedUrl, ratio: '3:4', weddingStyle: null });
      console.log('[generate] got taskId:', taskId);
      useAppStore.getState().updateTask(displayId, { id: taskId });
      setAnimating(false);
      pollTask(taskId);
    } catch (err: unknown) {
      console.error('[generate] API error:', err);
      setAnimating(false);
      useAppStore.getState().updateTask(displayId, { status: 'failed', message: '生成失败' });
    }
  };

  const pollTask = (taskId: string) => {
    let stopped = false;
    const poll = async () => {
      if (stopped) return;
      try {
        const store = useAppStore.getState();
        const status = await getTaskStatus(taskId);
        console.log('[poll] status:', status.status, status.progress + '%');
        if (stopped) return;
        store.updateTask(taskId, { status: status.status, resultUrl: status.resultUrl, progress: status.progress, message: status.message });
        if (status.status === 'completed' && status.resultUrl) {
          console.log('[poll] COMPLETED, opening preview');
          stopped = true;
          const task = store.taskQueue.find((t) => t.id === taskId);
          const work = { id: `work_${taskId}`, sceneText: task?.sceneText || '', coverUrl: status.resultUrl, avatarUrl: null, ratio: '3:4' as const, createdAt: Date.now() };
          store.addWork(work);
          store.completeTask(taskId);
          if (store.activeTab !== 'mine') store.setActiveTab('mine');
          store.setPreviewWork(work);
          return;
        }
        if (status.status === 'failed') { stopped = true; return; }
        if (status.status === 'cancelled') { stopped = true; store.completeTask(taskId); return; }
        if (!stopped) setTimeout(poll, 2000);
      } catch (e) { console.error('[poll] error:', e); if (!stopped) setTimeout(poll, 3000); }
    };
    setTimeout(poll, 1500);
  };

  return (
    <div className="relative w-full">
      {/* Input row */}
      <div className={`flex items-center bg-white/[0.12] backdrop-blur-xl border-2 rounded-2xl transition-all duration-300 h-14 md:h-[56px]
        ${(sceneInput || focused) ? 'border-[#0071e3] shadow-[0_0_32px_rgba(0,113,227,0.15)]' : 'border-white/10 hover:border-[#0071e3]'}
      `}>
        {/* Avatar square — file input covers button area for universal mobile support */}
        <div className="relative group/tip ml-2.5 flex-shrink-0 w-9 h-9">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarUpload}
            className="absolute inset-0 w-full h-full opacity-0 z-10"
            style={{ fontSize: 0 }}
            title="上传形象照"
          />
          <div
            className={`absolute inset-0 rounded-lg flex items-center justify-center overflow-hidden transition-all duration-200 pointer-events-none
              ${hasAvatar ? 'ring-1 ring-white/20 group-hover/tip:ring-white/50 group-hover/tip:scale-105' : 'border-2 border-dashed border-white/30 group-hover/tip:border-white/50 group-hover/tip:bg-white/[0.1] group-hover/tip:scale-105'}`}
          >
            {avatarImage.uploadStatus === 'uploading' ? (
              <svg className="animate-spin h-4 w-4 text-white/40" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2.5" className="opacity-15" />
                <path d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" className="opacity-50" />
              </svg>
            ) : hasAvatar && avatarImage.previewUrl ? (
              <Image src={avatarImage.previewUrl} alt="形象照" width={36} height={36} className="object-cover w-full h-full"
                unoptimized={avatarImage.previewUrl.startsWith('blob:') || avatarImage.previewUrl.startsWith('data:')} />
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2" strokeLinecap="round">
                <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            )}
          </div>
          {/* Tooltip */}
          <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur-md text-white text-xs whitespace-nowrap opacity-0 group-hover/tip:opacity-100 transition-opacity duration-100 pointer-events-none">
            请上传全身照
          </div>
        </div>

        {/* Text input */}
        <input
          type="text" value={sceneInput}
          onChange={(e) => { let val = e.target.value; if (val.length > MAX_SCENE_LENGTH) val = val.slice(0, MAX_SCENE_LENGTH); setSceneInput(val); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="描述你想要的场景..."
          className="flex-1 border-none outline-none text-[16px] text-white placeholder-white/18 bg-transparent min-w-0 px-2 md:px-3"
          maxLength={MAX_SCENE_LENGTH}
        />

        {/* Generate button — same height (40px) as avatar */}
        <motion.button
          type="button" onClick={handleGenerate} disabled={!canGenerate}
          whileTap={canGenerate ? { scale: 0.96 } : undefined}
          whileHover={canGenerate ? { scale: 1.02 } : undefined}
          className={`flex-shrink-0 h-9 mr-2.5 px-5 rounded-lg text-[14px] md:text-[15px] font-semibold transition-all duration-300
            ${canGenerate
              ? 'bg-gradient-to-r from-[#0071e3] to-[#5e5ce6] text-white shadow-[0_0_24px_rgba(0,113,227,0.25)] hover:shadow-[0_0_32px_rgba(94,92,230,0.4)] cursor-pointer'
              : 'bg-white/[0.03] text-white/12 cursor-not-allowed'}
          `}>
          {isAnimating ? (
            <svg className="animate-spin h-4 w-4 text-white mx-auto" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
              <path d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" className="opacity-75" />
            </svg>
          ) : '去出片'}
        </motion.button>
      </div>

      {/* No avatar prompt */}
      {trimmed && !hasAvatar && (
        <button type="button" onClick={() => setDrawerOpen(true)}
          className="w-full mt-2.5 py-2 text-center text-[13px] text-amber-400/80 hover:text-amber-300 transition-colors">
          请先上传形象照才能出片 →
        </button>
      )}

      <QuickTags />
    </div>
  );
}
