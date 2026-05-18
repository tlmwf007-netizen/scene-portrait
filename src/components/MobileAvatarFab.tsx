'use client';

import { useAppStore } from '@/store/useAppStore';

export default function MobileAvatarFab() {
  const setDrawerOpen = useAppStore((s) => s.setDrawerOpen);
  const avatarImage = useAppStore((s) => s.avatarImage);
  const hasAvatar = avatarImage.uploadStatus === 'success' && avatarImage.previewUrl;

  if (hasAvatar) {
    return (
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        className="md:hidden fixed bottom-6 right-4 z-40 w-11 h-11 rounded-full border-2 border-white/20 shadow-lg active:scale-95 transition-transform overflow-hidden"
      >
        <img src={avatarImage.previewUrl!} alt="" className="w-full h-full object-cover" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setDrawerOpen(true)}
      className="md:hidden fixed bottom-6 right-4 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full bg-black/80 backdrop-blur-md border border-white/15 shadow-lg active:scale-95 transition-transform"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 22c0-4.4 3.6-8 8-8s8 3.6 8 8" />
      </svg>
      <span className="text-white text-sm font-medium">我的</span>
    </button>
  );
}
