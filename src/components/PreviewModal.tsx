'use client';

import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '@/store/useAppStore';
import { isPresetCase } from '@/types';
import { requestGenerate, getTaskStatus } from '@/lib/api';

function addWatermark(imageUrl: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = document.createElement('img');
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // Downscale for faster mobile processing
      const maxW = 800;
      const scale = Math.min(1, maxW / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Watermark at bottom
      const wmH = Math.round(canvas.height * 0.06);
      const fontSize = Math.round(wmH * 0.6);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = `${fontSize}px -apple-system, "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('随片 EveryPic', canvas.width / 2, canvas.height - wmH / 2);

      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('canvas failed'));
      }, 'image/jpeg', 0.80);
    };
    img.onerror = reject;
    img.src = imageUrl;
  });
}

export default function PreviewModal() {
  const previewWork = useAppStore((s) => s.previewWork);
  const setPreviewWork = useAppStore((s) => s.setPreviewWork);
  const setSceneInput = useAppStore((s) => s.setSceneInput);

  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [imgLoading, setImgLoading] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ startX: 0, startY: 0, panX: 0, panY: 0 });
  const previewImgRef = useRef<HTMLImageElement>(null);

  // Reset on new image
  useEffect(() => { setScale(1); setPan({ x: 0, y: 0 }); setImgLoading(true); }, [previewWork]);

  // Handle cached images
  useEffect(() => {
    if (previewImgRef.current?.complete && previewImgRef.current.naturalWidth > 0) {
      setImgLoading(false);
    }
  }, [previewWork]);

  // Mouse drag to pan when zoomed
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragging) return;
      setPan({
        x: dragRef.current.panX + (e.clientX - dragRef.current.startX),
        y: dragRef.current.panY + (e.clientY - dragRef.current.startY),
      });
    };
    const onUp = () => setDragging(false);
    if (dragging) {
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragging]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale <= 1) return;
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y };
    setDragging(true);
  };

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setPreviewWork(null); };
    if (previewWork) window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [previewWork, setPreviewWork]);

  // Mouse wheel zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !previewWork) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      setScale((prev) => {
        const delta = e.deltaY > 0 ? -0.15 : 0.15;
        return Math.max(0.5, Math.min(4, prev + delta));
      });
    };
    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  }, [previewWork]);

  const handleSave = async () => {
    if (!previewWork) return;
    try {
      const blob = await addWatermark(previewWork.coverUrl);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = url;
      a.download = `随片 EveryPic_${ts}.jpg`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      window.open(previewWork.coverUrl, '_blank');
    }
  };

  const handleRecreate = () => {
    if (!previewWork) return;
    setSceneInput(previewWork.sceneText);
    setPreviewWork(null);
    document.querySelector('section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleGoGenerate = async () => {
    if (!previewWork || !isPresetCase(previewWork)) return;
    const store = useAppStore.getState();
    if (store.isAnimating) return;
    const avatarUrl = store.avatarImage.uploadedUrl;
    if (!avatarUrl) {
      const { loadAvatars } = await import('@/lib/storage');
      const saved = loadAvatars();
      if (saved.length > 0) { useAppStore.getState().setDrawerDefaultTab('avatar'); useAppStore.getState().setDrawerOpen(true); }
      else { alert('请先在输入框左侧上传形象照'); }
      return;
    }
    const sceneText = previewWork.sceneText;
    const displayId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    store.addTask({ id: displayId, sceneText, avatarUrl, status: 'queued', resultUrl: null, progress: 0, message: '排队中...', createdAt: Date.now() });
    store.setAnimating(true);
    setPreviewWork(null);
    store.setActiveTab('mine');
    setTimeout(() => {
      document.querySelector('section.border-t')?.scrollIntoView({ behavior: 'smooth' });
    }, 200);

    try {
      const { taskId } = await requestGenerate({ sceneText, avatarUrl, ratio: '3:4', weddingStyle: null, promptText: previewWork.promptText });
      useAppStore.getState().updateTask(displayId, { id: taskId });
      useAppStore.getState().setAnimating(false);
      pollFromPreview(taskId);
    } catch {
      useAppStore.getState().setAnimating(false);
      useAppStore.getState().updateTask(displayId, { status: 'failed', message: '生成失败' });
    }
  };

  const pollFromPreview = (taskId: string) => {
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
          store.addWork(work);
          store.completeTask(taskId);
          if (store.activeTab !== 'mine') store.setActiveTab('mine');
          store.setPreviewWork(work);
          return;
        }
        if (status.status === 'failed' || status.status === 'cancelled') { stopped = true; return; }
        if (!stopped) setTimeout(poll, 2000);
      } catch { if (!stopped) setTimeout(poll, 3000); }
    };
    setTimeout(poll, 1500);
  };

  const handleShare = async () => {
    if (!previewWork) return;
    try {
      // Try file share first, then URL share, then clipboard
      if (navigator.share && navigator.canShare) {
        try {
          const blob = await addWatermark(previewWork.coverUrl);
          const file = new File([blob], '随片 EveryPic.jpg', { type: 'image/jpeg' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file] });
            return;
          }
        } catch {}
        // Fallback: share URL
        try {
          await navigator.share({ title: '随片 EveryPic', url: window.location.href });
          return;
        } catch {}
      }
      // Clipboard fallback
      await navigator.clipboard.writeText(window.location.origin + previewWork.coverUrl);
      alert('图片链接已复制到剪贴板');
    } catch { /* cancelled */ }
  };

  return (
    <AnimatePresence>
      {previewWork && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={() => setPreviewWork(null)}
          className="fixed inset-0 z-[200] bg-black/95 flex flex-col items-center justify-center"
        >
          {/* Close button */}
          <button
            type="button"
            onClick={() => setPreviewWork(null)}
            className="absolute top-4 right-4 z-[210] w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>

          {/* Zoom indicator */}
          {scale !== 1 && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[210] px-3 py-1 rounded-full bg-white/10 text-white text-xs">
              {Math.round(scale * 100)}%
            </div>
          )}

          {/* Image */}
          <motion.div
            ref={containerRef}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
            className="relative w-[90vw] h-[75vh] md:h-[85vh] flex items-center justify-center overflow-hidden"
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
          >
            {imgLoading && (
              <svg className="animate-spin h-8 w-8 text-white/30 absolute" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2.5" className="opacity-15" />
                <path d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" className="opacity-50" />
              </svg>
            )}
            <img
              ref={previewImgRef}
              src={previewWork.coverUrl}
              alt={previewWork.sceneText}
              className="max-w-full max-h-full object-contain select-none"
              style={{
                transform: `scale(${scale}) translate(${pan.x / scale}px, ${pan.y / scale}px)`,
                cursor: scale > 1 ? (dragging ? 'grabbing' : 'grab') : 'default',
                opacity: imgLoading ? 0 : 1,
              }}
              draggable={false}
              onLoad={() => setImgLoading(false)}
              onMouseDown={handleMouseDown}
            />
          </motion.div>

          {/* Zoom hint */}
          <p className="absolute bottom-16 text-white/20 text-xs">滚轮缩放</p>

          {/* Bottom action bar */}
          <motion.div
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.25 }}
            className="absolute bottom-0 inset-x-0 h-14 flex items-center justify-center gap-6 md:gap-8 bg-white/10 backdrop-blur-md"
          >
            <button type="button" onClick={handleSave} className="flex items-center gap-1.5 text-white text-sm hover:text-white/80 transition-colors">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              保存到本地
            </button>
            {previewWork && isPresetCase(previewWork) ? (
              <button type="button" onClick={handleGoGenerate} className="flex items-center gap-1.5 text-white text-sm hover:text-white/80 transition-colors">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="5 12 12 5 19 12" /><line x1="12" y1="5" x2="12" y2="19" />
                </svg>
                去出片
              </button>
            ) : (
              <button type="button" onClick={handleRecreate} className="flex items-center gap-1.5 text-white text-sm hover:text-white/80 transition-colors">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                </svg>
                再拍一次
              </button>
            )}
            <button type="button" onClick={handleShare} className="flex items-center gap-1.5 text-white text-sm hover:text-white/80 transition-colors">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
              分享
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
