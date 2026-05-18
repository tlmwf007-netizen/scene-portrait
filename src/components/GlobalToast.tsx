'use client';

import { useEffect } from 'react';
import { useAppStore } from '@/store/useAppStore';

export default function GlobalToast() {
  useEffect(() => {
    const handleOffline = () => {
      showToast('网络连接已断开');
    };
    const handleOnline = () => {
      showToast('网络已恢复');
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return null;
}

let toastId = 0;

export function showToast(message: string) {
  const id = ++toastId;
  // Create toast element
  const toast = document.createElement('div');
  toast.className =
    'fixed bottom-6 left-1/2 -translate-x-1/2 z-[300] px-5 py-2.5 rounded-full bg-[#1a1a1a] text-white text-sm shadow-lg animate-toast-in';
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('opacity-0');
    toast.classList.add('transition-opacity');
    toast.classList.add('duration-300');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}
