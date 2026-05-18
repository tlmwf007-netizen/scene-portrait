'use client';

import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '@/store/useAppStore';
import { ALLOWED_IMAGE_TYPES, MAX_AVATAR_SIZE_MB } from '@/lib/constants';
import { uploadAvatar } from '@/lib/api';

import { loadAvatars as loadFromStorage, saveAvatars as saveToStorage } from '@/lib/storage';

const emptyAvatar = { file: null as File | null, previewUrl: null as string | null, uploadStatus: 'idle' as const, uploadedUrl: null as string | null };
interface SavedAvatar { url: string; createdAt: number; }

function loadAvatars(): SavedAvatar[] {
  const list = loadFromStorage();
  // migrate old format
  return list.map((a: { full?: string; url?: string; thumb?: string; createdAt?: number }) => ({
    url: (a as SavedAvatar).url || (a as { full?: string }).full || '',
    createdAt: (a as SavedAvatar).createdAt || Date.now(),
  })).filter((a: SavedAvatar) => a.url);
}

function saveAvatars(avatars: SavedAvatar[]) {
  saveToStorage(avatars);
}

export default function AvatarPanel() {
  const isOpen = useAppStore((s) => s.avatarPanelOpen);
  const setOpen = useAppStore((s) => s.setAvatarPanelOpen);
  const avatarImage = useAppStore((s) => s.avatarImage);
  const removeAvatar = useAppStore((s) => s.removeAvatar);
  const [savedAvatars, setSavedAvatars] = useState<SavedAvatar[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (isOpen) setSavedAvatars(loadAvatars()); }, [isOpen]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    if (isOpen) window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, setOpen]);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) { alert('仅支持图片格式'); return; }
    if (file.size > MAX_AVATAR_SIZE_MB * 1024 * 1024) { alert('图片需≤20MB'); return; }

    const previewUrl = URL.createObjectURL(file);
    setUploading(true);
    try {
      const result = await uploadAvatar(file);
      useAppStore.setState({
        avatarImage: { file, previewUrl, uploadStatus: 'success', uploadedUrl: result.url },
      });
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
    useAppStore.setState({
      avatarImage: { file: null, previewUrl: av.url, uploadStatus: 'success', uploadedUrl: av.url },
    });
  };

  const deleteAvatar = (url: string) => {
    const avatars = loadAvatars().filter((a) => a.url !== url);
    saveAvatars(avatars);
    setSavedAvatars(avatars);
    // If deleting the current avatar, remove it
    if (avatarImage.uploadedUrl === url) {
      useAppStore.setState({ avatarImage: { ...emptyAvatar } });
    }
  };

  const hasAvatar = avatarImage.uploadStatus === 'success' && avatarImage.previewUrl;

  // Display list: history in original order, current one just marked
  const displayList = savedAvatars.map((av) => ({
    ...av,
    isCurrent: hasAvatar && av.url === avatarImage.uploadedUrl,
  }));
  // If current avatar is not in history (e.g. uploaded from input bar directly), add it at the end
  if (hasAvatar && avatarImage.uploadedUrl && !savedAvatars.some((a) => a.url === avatarImage.uploadedUrl)) {
    displayList.push({ url: avatarImage.uploadedUrl, createdAt: Date.now(), isCurrent: true });
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }} onClick={() => setOpen(false)}
            className="fixed inset-0 z-[100] bg-black/30" />
          <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
            className="fixed top-0 right-0 z-[101] h-full w-[67vw] md:w-[380px] bg-white shadow-2xl flex flex-col">
            <div className="flex items-center justify-between h-14 px-4 border-b border-[#f0f0f0] flex-shrink-0">
              <h2 className="text-base font-semibold text-[#1a1a1a]">我的形象</h2>
              <button type="button" onClick={() => setOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-5">
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp"
                onChange={handleFilePicked} className="hidden" />

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {/* Upload card — always first, supports click & drag */}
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
                    ${dragOver ? 'border-[#0071e3] bg-[#e8f0fe]/30' : 'border-[#d0d0d0] bg-gray-50 hover:border-[#0071e3] hover:bg-[#e8f0fe]/50'}
                  `}
                >
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="absolute inset-0 w-full h-full flex flex-col items-center justify-center"
                  >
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
                    <div key={`${i}-${av.createdAt}`} className={`relative aspect-[3/4] rounded-xl overflow-hidden bg-gray-100 transition-all duration-200 group
                      ${av.isCurrent ? 'ring-2 ring-[#1a1a1a]' : 'hover:ring-1 hover:ring-gray-300'}`}
                    >
                      <button type="button" onClick={() => av.isCurrent ? removeAvatar() : selectSaved(av)}
                        className="absolute inset-0 w-full h-full">
                        <img src={av.url} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                      </button>
                      {/* Delete button */}
                      <button type="button" onClick={(e) => { e.stopPropagation(); if (confirm('确定删除这张形象照？')) deleteAvatar(av.url); }}
                        className="absolute top-1 right-1 w-8 h-8 rounded-full bg-black/40 hover:bg-red-500 flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all duration-200 z-10">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
                          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                      {av.isCurrent && (
                        <div className="absolute bottom-0 inset-x-0 bg-[#1a1a1a] text-white text-[11px] py-1 text-center font-medium pointer-events-none">
                          使用中
                        </div>
                      )}
                    </div>
                  ))}
                </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
