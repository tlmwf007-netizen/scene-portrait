'use client';

import { useEffect, useState, useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { TAB_ORDER, TAB_LABELS } from '@/lib/constants';
import type { TabKey } from '@/types';

export default function TopNav() {
  const setDrawerOpen = useAppStore((s) => s.setDrawerOpen);
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const showSticky = useAppStore((s) => s.showStickyTabs);
  const [scrolled, setScrolled] = useState(false);
  const lastScrolled = useRef(false);

  useEffect(() => {
    const onScroll = () => {
      const is = window.scrollY > 10;
      if (is !== lastScrolled.current) {
        lastScrolled.current = is;
        setScrolled(is);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleTabClick = (tab: TabKey) => {
    setActiveTab(tab);
    const navH = 48;
    window.scrollTo({ top: window.innerHeight - navH, behavior: 'smooth' });
  };

  const bgClass = scrolled
    ? 'bg-black/80 backdrop-blur-[26px] border-b border-white/[0.06]'
    : 'bg-transparent';

  return (
    <nav className={`sticky top-0 z-50 hidden md:flex items-center justify-between h-11 md:h-12 px-4 md:pl-9 md:pr-7 transition-all duration-300 ${bgClass}`}>
      {/* Logo — desktop only */}
      <span className={`hidden md:block text-lg md:text-xl font-extrabold tracking-tight select-none flex-shrink-0 transition-colors duration-300
        ${scrolled ? 'text-[#1d1d1f] md:text-white' : 'text-white'}`}>
        随<span className="text-violet-400">片</span> <span className={`font-extrabold tracking-tight transition-colors duration-300 ${scrolled ? 'text-black/20 md:text-white/30' : 'text-white/30'}`}>EveryPic</span>
      </span>

      {/* Desktop tabs */}
      {showSticky && (
      <div className="hidden md:flex items-center gap-1 md:absolute md:left-1/2 md:-translate-x-1/2">
        {TAB_ORDER.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => handleTabClick(tab)}
            className={`px-2.5 md:px-3 py-2 md:py-1 rounded-lg text-[14px] md:text-[13px] font-medium transition-colors whitespace-nowrap
              ${activeTab === tab ? 'text-white font-extrabold' : 'text-white/40 hover:text-white/70'}
            `}
          >
            {TAB_LABELS[tab]}
          </button>
        ))}
      </div>
      )}

      {/* "我的" — desktop only, mobile uses FAB */}
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        className="hidden md:flex items-center gap-1.5 px-4 py-2 rounded-lg transition-colors flex-shrink-0 group"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="text-white/50 group-hover:text-white/70 -mt-px">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 22c0-4.4 3.6-8 8-8s8 3.6 8 8" />
        </svg>
        <span className="text-sm font-medium text-white/50 group-hover:text-white/70">我的</span>
      </button>
    </nav>
  );
}
