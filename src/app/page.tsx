'use client';

import { useEffect, useState, useCallback, useRef, lazy, Suspense } from 'react';
import TopNav from '@/components/TopNav';
import HeroSection from '@/components/HeroSection';
import GallerySection from '@/components/GallerySection';
import FlyAnimation from '@/components/FlyAnimation';
import MobileAvatarFab from '@/components/MobileAvatarFab';
import { useAppStore } from '@/store/useAppStore';

const PreviewModal = lazy(() => import('@/components/PreviewModal'));
const GlobalToast = lazy(() => import('@/components/GlobalToast'));
const MyPanel = lazy(() => import('@/components/MyPanel'));

interface FlyInstance {
  id: string;
  startRect: DOMRect;
}

export default function Home() {
  const loadWorks = useAppStore((s) => s.loadWorks);
  const initActiveTab = useAppStore((s) => s.initActiveTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const myWorks = useAppStore((s) => s.myWorks);
  const setShowStickyTabs = useAppStore((s) => s.setShowStickyTabs);
  const [flyInstances, setFlyInstances] = useState<FlyInstance[]>([]);
  const didInit = useRef(false);

  useEffect(() => {
    loadWorks();
    initActiveTab();
  }, [loadWorks, initActiveTab]);

  // After works loaded: has records → mine, no records → all
  useEffect(() => {
    if (didInit.current || !myWorks) return;
    didInit.current = true;
    const hasStorageTab = (() => { try { return !!localStorage.getItem('ap_last_tab'); } catch { return false; } })();
    if (!hasStorageTab) {
      setActiveTab(myWorks.length > 0 ? 'mine' : 'all');
    }
  }, [myWorks, setActiveTab]);

  // Scroll-based: show top tabs when gallery TabBar has scrolled behind the sticky nav
  useEffect(() => {
    const check = () => {
      const tabNav = document.querySelector('section.border-t nav');
      if (!tabNav) return;
      setShowStickyTabs(tabNav.getBoundingClientRect().top <= 48);
    };
    check(); // initial check
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [setShowStickyTabs]);

  const handleFlyStart = useCallback((cardRect: DOMRect, cardId: string) => {
    setFlyInstances((prev) => [...prev, { id: cardId, startRect: cardRect }]);
  }, []);

  const handleFlyComplete = useCallback((id: string) => {
    setFlyInstances((prev) => prev.filter((inst) => inst.id !== id));
  }, []);

  return (
    <>
      <TopNav />
      <main className="flex-1">
        <HeroSection />
        <GallerySection onFlyStart={handleFlyStart} />
      </main>

      {/* Overlays */}
      <FlyAnimation instances={flyInstances} onComplete={handleFlyComplete} />
      <Suspense fallback={null}><MyPanel /></Suspense>
      <MobileAvatarFab />
      <Suspense fallback={null}><PreviewModal /></Suspense>
      <Suspense fallback={null}><GlobalToast /></Suspense>
    </>
  );
}
