'use client';

import { useRef, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useAppStore } from '@/store/useAppStore';
import { TAB_ORDER, TAB_LABELS } from '@/lib/constants';

export default function TabBar() {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setDrawerOpen = useAppStore((s) => s.setDrawerOpen);
  const generatingCount = useAppStore((s) => s.generatingCount);
  const taskQueue = useAppStore((s) => s.taskQueue);
  const navRef = useRef<HTMLElement>(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });
  const [measured, setMeasured] = useState(false);

  const activeCount = taskQueue.filter((t) => t.status === 'queued' || t.status === 'prompting' || t.status === 'generating').length;
  const failedCount = taskQueue.filter((t) => t.status === 'failed').length;
  const completedCount = taskQueue.filter((t) => t.status === 'completed').length;
  const badgeCount = activeCount || failedCount || completedCount;
  const badgeColor = failedCount > 0 ? 'bg-red-500' : activeCount > 0 ? 'bg-[#0071e3]' : 'bg-green-500';

  const updateIndicator = () => {
    if (!navRef.current) return;
    const activeBtn = navRef.current.querySelector(`button[data-tab="${activeTab}"]`) as HTMLElement;
    if (activeBtn) {
      const navRect = navRef.current.getBoundingClientRect();
      const btnRect = activeBtn.getBoundingClientRect();
      setIndicator({ left: btnRect.left - navRect.left, width: btnRect.width });
      setMeasured(true);
    }
  };

  useEffect(() => { updateIndicator(); }, [activeTab]);

  // Update on resize
  useEffect(() => {
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, []);

  return (
    <div className="relative overflow-visible">
      <nav ref={navRef} className="flex gap-4 md:gap-6 overflow-x-auto no-scrollbar justify-center pb-1 relative px-2 md:px-0" style={{ WebkitOverflowScrolling: 'touch' }}>
        {TAB_ORDER.map((tab) => (
          <button
            key={tab}
            data-tab={tab}
            type="button"
            onClick={() => { setActiveTab(tab); if (tab === 'mine') setDrawerOpen(true); }}
            className={`relative flex-shrink-0 px-2 md:px-5 py-2.5 text-[14px] md:text-[16px] transition-colors duration-200 whitespace-nowrap cursor-pointer
              ${activeTab === tab ? 'text-[#0071e3] font-extrabold' : 'text-[#86868b] font-medium hover:text-[#0071e3]'}
            `}
          >
            {TAB_LABELS[tab]}
            {/* Badge on "我的出片" — positioned at top-right of text */}
            {tab === 'mine' && badgeCount > 0 && (
              <span className={`absolute top-0 right-0 min-w-[17px] h-[17px] flex items-center justify-center rounded-full text-[10px] font-bold text-white px-1 leading-none pointer-events-none mt-0.5 -mr-1 ${badgeColor}`}>
                {badgeCount > 99 ? '99+' : badgeCount}
              </span>
            )}
          </button>
        ))}
        {/* Sliding underline indicator — 20px wide, centered below active tab */}
        {measured && (
        <motion.div
          className="absolute bottom-1 h-[3px] bg-[#0071e3] rounded-full"
          initial={false}
          animate={{ left: indicator.left + (indicator.width - 20) / 2, width: 20 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        />
        )}
      </nav>
    </div>
  );
}
