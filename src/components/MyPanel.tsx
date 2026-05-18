'use client';

import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '@/store/useAppStore';
import { ALLOWED_IMAGE_TYPES, MAX_AVATAR_SIZE_MB } from '@/lib/constants';
import { uploadAvatar } from '@/lib/api';
import { loadAvatars as loadFromStorage, saveAvatars as saveToStorage } from '@/lib/storage';
import { resolveDisplayName } from '@/data/presetCases';
import type { WorkItem } from '@/types';

const emptyAvatar = { file: null as File | null, previewUrl: null as string | null, uploadStatus: 'idle' as const, uploadedUrl: null as string | null };
interface SavedAvatar { url: string; createdAt: number; }

function loadAvatars(): SavedAvatar[] {
  return (loadFromStorage() as Array<{ url?: string; full?: string; createdAt?: number }>)
    .map((a) => ({ url: a.url || a.full || '', createdAt: a.createdAt || Date.now() }))
    .filter((a) => a.url);
}

function saveAvatars(avatars: SavedAvatar[]) { saveToStorage(avatars); }

type PanelTab = 'avatar' | 'works';

export default function MyPanel() {
  const isOpen = useAppStore((s) => s.isDrawerOpen);
  const setOpen = useAppStore((s) => s.setDrawerOpen);
  const avatarImage = useAppStore((s) => s.avatarImage);
  const removeAvatar = useAppStore((s) => s.removeAvatar);
  const myWorks = useAppStore((s) => s.myWorks);
  const setPreviewWork = useAppStore((s) => s.setPreviewWork);
  const setSceneInput = useAppStore((s) => s.setSceneInput);
  const drawerDefaultTab = useAppStore((s) => s.drawerDefaultTab);

  const hasAvatar = avatarImage.uploadStatus === 'success' && avatarImage.previewUrl;
  const [tab, setTab] = useState<PanelTab>('works');
  const [savedAvatars, setSavedAvatars] = useState<SavedAvatar[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Batch delete state
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => { if (isOpen) setSavedAvatars(loadAvatars()); }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTab(drawerDefaultTab);
      useAppStore.getState().setDrawerDefaultTab('works');
    }
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    if (isOpen) window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, setOpen]);

  const compressImage = (file: File, maxPx = 1200, quality = 0.75): Promise<File> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => {
          if (blob) resolve(new File([blob], file.name, { type: 'image/jpeg' }));
          else reject(new Error('compress failed'));
        }, 'image/jpeg', quality);
      };
      img.onerror = () => reject(new Error('image load failed'));
      img.src = URL.createObjectURL(file);
    });
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) { alert('仅支持图片格式'); return; }
    if (file.size > MAX_AVATAR_SIZE_MB * 1024 * 1024) { alert('图片需≤20MB'); return; }
    setUploading(true);
    try {
      // Compress on client before upload for speed (especially on mobile / ngrok)
      const compressed = await compressImage(file);
      const previewUrl = URL.createObjectURL(compressed);
      const result = await uploadAvatar(compressed);
      useAppStore.setState({ avatarImage: { file, previewUrl, uploadStatus: 'success', uploadedUrl: result.url } });
      const avatars = loadAvatars();
      if (!avatars.some((a) => a.url === result.url)) {
        avatars.unshift({ url: result.url, createdAt: Date.now() });
        saveAvatars(avatars);
      }
      setSavedAvatars(loadAvatars());
    } catch {
      useAppStore.setState((s) => ({ avatarImage: { ...s.avatarImage, uploadStatus: 'error' } }));
      alert('上传失败，请重试');
    } finally { setUploading(false); e.target.value = ''; }
  };

  const selectSaved = (av: SavedAvatar) => {
    useAppStore.setState({ avatarImage: { file: null, previewUrl: av.url, uploadStatus: 'success', uploadedUrl: av.url } });
  };

  const deleteAvatar = (url: string) => {
    const avatars = loadAvatars().filter((a) => a.url !== url);
    saveAvatars(avatars);
    setSavedAvatars(avatars);
    if (avatarImage.uploadedUrl === url) {
      useAppStore.setState({ avatarImage: { ...emptyAvatar } });
    }
  };

  const displayList = savedAvatars.map((av) => ({
    ...av, isCurrent: hasAvatar && av.url === avatarImage.uploadedUrl,
  }));
  if (hasAvatar && avatarImage.uploadedUrl && !savedAvatars.some((a) => a.url === avatarImage.uploadedUrl)) {
    displayList.push({ url: avatarImage.uploadedUrl, createdAt: Date.now(), isCurrent: true });
  }

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) { next.delete(id); if (next.size === 0) setSelectMode(false); }
    else next.add(id);
    setSelectedIds(next);
  };

  const handleBatchDelete = () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`确定删除选中的 ${selectedIds.size} 张作品吗？`)) return;
    const store = useAppStore.getState();
    selectedIds.forEach((id) => store.removeWork(id));
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  const handleRecreate = (work: WorkItem) => {
    setSceneInput(work.sceneText);
    setOpen(false);
    document.querySelector('section')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }} onClick={() => setOpen(false)}
            className="fixed inset-0 z-[100] bg-black/30" />
          <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
            className="fixed top-0 right-0 z-[101] h-full w-[85vw] md:w-[420px] bg-white shadow-2xl flex flex-col">
            {/* Tabs + Close */}
            <div className="flex items-center justify-between px-4 flex-shrink-0 border-b border-[#f0f0f0]">
              <div className="flex gap-6 pt-[10px]">
                <button type="button" onClick={() => setTab('works')}
                  className={`relative pb-2.5 text-[15px] transition-colors duration-200 whitespace-nowrap cursor-pointer
                    ${tab === 'works' ? 'text-[#0071e3] font-extrabold' : 'text-[#86868b] font-medium hover:text-[#0071e3]'}`}>
                  我的出片
                  {tab === 'works' && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-[3px] bg-[#0071e3] rounded-full" />}
                </button>
                <button type="button" onClick={() => setTab('avatar')}
                  className={`relative pb-2.5 text-[15px] transition-colors duration-200 whitespace-nowrap cursor-pointer
                    ${tab === 'avatar' ? 'text-[#0071e3] font-extrabold' : 'text-[#86868b] font-medium hover:text-[#0071e3]'}`}>
                  我的形象
                  {tab === 'avatar' && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-[3px] bg-[#0071e3] rounded-full" />}
                </button>
              </div>
              <button type="button" onClick={() => setOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-4 pb-8">
              {tab === 'avatar' && (
                <div className="pt-4">
                  <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp"
                    onChange={handleFilePicked} className="hidden" />
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    <div
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDragOver(true); }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault(); e.stopPropagation(); setDragOver(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) {
                          const synthetic = { target: { files: [file], value: '' } } as unknown as React.ChangeEvent<HTMLInputElement>;
                          handleFilePicked(synthetic);
                        }
                      }}
                      className={`relative aspect-[3/4] rounded-xl border-2 border-dashed transition-all duration-200 group
                        ${dragOver ? 'border-[#0071e3] bg-[#e8f0fe]/30' : 'border-[#d0d0d0] bg-gray-50 hover:border-[#0071e3] hover:bg-[#e8f0fe]/50'}`}>
                      <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading}
                        className="absolute inset-0 w-full h-full flex flex-col items-center justify-center">
                        {uploading ? (
                          <svg className="animate-spin h-6 w-6 text-[#0071e3]" viewBox="0 0 24 24" fill="none">
                            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
                            <path d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" className="opacity-75" />
                          </svg>
                        ) : (
                          <>
                            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#afafb2" strokeWidth="1.5" className="mb-2 group-hover:stroke-[#0071e3] transition-colors">
                              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                            </svg>
                            <span className="text-[12px] text-[#999] text-center leading-tight px-2 group-hover:text-[#0071e3] transition-colors">点击上传全身照</span>
                          </>
                        )}
                      </button>
                    </div>
                    {displayList.map((av, i) => (
                      <div key={`${i}-${av.createdAt}`}
                        className={`relative aspect-[3/4] rounded-xl overflow-hidden bg-gray-100 transition-all duration-200 group
                          ${av.isCurrent ? 'ring-2 ring-[#1a1a1a]' : 'hover:ring-1 hover:ring-gray-300'}`}>
                        <button type="button" onClick={() => av.isCurrent ? removeAvatar() : selectSaved(av)}
                          className="absolute inset-0 w-full h-full">
                          <img src={av.url} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                        </button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); if (confirm('确定删除这张形象照？')) deleteAvatar(av.url); }}
                          className="absolute top-1 right-1 w-8 h-8 rounded-full bg-black/40 hover:bg-red-500 flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all duration-200 z-10">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
                            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                        {av.isCurrent && (
                          <div className="absolute bottom-0 inset-x-0 bg-[#1a1a1a] text-white text-[11px] py-1 text-center font-medium pointer-events-none">使用中</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'works' && (
                <>
                  {myWorks.length > 0 && (
                    <div className="flex items-center justify-between mb-2 pt-4">
                      {selectMode ? (
                        <>
                          <span className="text-sm text-[#86868b]">已选 {selectedIds.size} 张</span>
                          <div className="flex gap-2">
                            <button type="button" onClick={handleBatchDelete} disabled={selectedIds.size === 0}
                              className="text-sm text-red-400 hover:text-red-500 transition-colors disabled:opacity-30">删除所选</button>
                            <button type="button" onClick={() => { setSelectMode(false); setSelectedIds(new Set()); }}
                              className="text-sm text-[#afafb2] hover:text-[#86868b] transition-colors">取消</button>
                          </div>
                        </>
                      ) : (
                        <>
                          <span className="text-sm text-[#afafb2]">{myWorks.length} 张作品</span>
                          <button type="button" onClick={() => setSelectMode(true)}
                            className="text-sm text-[#0071e3] hover:text-[#005bb5] transition-colors">批量删除</button>
                        </>
                      )}
                    </div>
                  )}
                  {myWorks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#ccc" strokeWidth="1.2" className="mb-4">
                        <rect x="2" y="2" width="20" height="20" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="22 16 16 10 5 22" />
                      </svg>
                      <p className="text-sm text-[#999]">还没有作品</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      {myWorks.map((work) => (
                        <div key={work.id}
                          className="relative rounded-xl overflow-hidden bg-[#f5f5f5] shadow-[0_1px_4px_rgba(0,0,0,0.06)] cursor-pointer group"
                          style={{ aspectRatio: '3/4' }}
                          onClick={() => { selectMode ? toggleSelect(work.id) : setPreviewWork(work); }}>
                          {selectMode && (
                            <div className={`absolute top-2 left-2 z-10 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-colors
                              ${selectedIds.has(work.id) ? 'bg-[#0071e3] border-[#0071e3]' : 'bg-white/60 border-white'}`}>
                              {selectedIds.has(work.id) && (
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                              )}
                            </div>
                          )}
                          <div className={`absolute inset-0 bottom-[18%] ${selectMode && selectedIds.has(work.id) ? 'opacity-70' : ''}`}>
                            <img src={work.coverUrl} alt={work.sceneText.slice(0, 12)}
                              className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                          </div>
                          <div className="absolute bottom-0 inset-x-0 h-[18%] bg-white flex items-center justify-between px-2.5">
                            <span className="text-xs text-[#666] truncate flex-1 mr-2">{resolveDisplayName(work.sceneText)}</span>
                            <button type="button" onClick={(e) => { e.stopPropagation(); handleRecreate(work); }}
                              className="text-xs font-medium text-[#0071e3] hover:underline whitespace-nowrap">再拍一次</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
