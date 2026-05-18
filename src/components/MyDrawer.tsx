'use client';

import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import { useAppStore } from '@/store/useAppStore';
import { resolveDisplayName } from '@/data/presetCases';
import type { WorkItem } from '@/types';

type DrawerTab = 'generating' | 'completed';

function ShimmerCard({ message, progress }: { message: string; progress: number }) {
  return (
    <div
      className="relative rounded-xl overflow-hidden"
      style={{ aspectRatio: '3/4' }}
    >
      {/* Hero light effect — matches regular card image area (82%) */}
      <div className="absolute inset-0 bottom-[18%] bg-[#06060b] overflow-hidden">
        <div className="absolute w-[200%] h-[200%] -top-1/2 -left-1/2">
          <div className="absolute w-[120%] h-[120%] rounded-full bg-[#0071e3] opacity-[0.08] blur-[120px] animate-orb"
            style={{ top: '-20%', right: '-10%', animationDuration: '10s' }} />
          <div className="absolute w-[90%] h-[90%] rounded-full bg-[#5e5ce6] opacity-[0.08] blur-[100px] animate-orb--slow"
            style={{ bottom: '-15%', left: '-10%', animationDuration: '12s' }} />
          <div className="absolute w-[60%] h-[60%] rounded-full bg-[#30d158] opacity-[0.08] blur-[90px] animate-orb--slow"
            style={{ top: '30%', left: '40%', animationDuration: '13s' }} />
          <div className="absolute w-[50%] h-[50%] rounded-full bg-[#ff375f] opacity-[0.08] blur-[90px] animate-orb"
            style={{ top: '10%', left: '10%', animationDuration: '14s' }} />
          <div className="absolute w-[70%] h-[50%] rounded-full bg-gradient-to-r from-[#0071e3]/12 via-[#5e5ce6]/12 to-[#0071e3]/12 blur-[90px]"
            style={{ top: '45%', left: '50%', marginLeft: '-35%', marginTop: '-20%' }} />
        </div>
        <div className="absolute inset-0 opacity-[0.02]"
          style={{
            backgroundImage: 'linear-gradient(rgba(255,255,255,0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.25) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
            maskImage: 'radial-gradient(ellipse 80% 70% at 50% 50%, black 30%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 50%, black 30%, transparent 80%)',
          }} />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(6,6,11,0.5)_100%)]" />
        {/* Generating label */}
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-white/25 text-sm font-medium tracking-wider">正在生成中</span>
        </div>
      </div>
      {/* Bottom progress — matches regular card height */}
      <div className="absolute bottom-0 inset-x-0 h-[18%] bg-white flex flex-col justify-center px-2.5">
        <span className="text-xs text-[#86868b] truncate">{message}</span>
        <div className="mt-1 w-full h-1 bg-[#e8e8ed] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#1a1a1a] rounded-full transition-all duration-700 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export default function MyDrawer() {
  const isDrawerOpen = useAppStore((s) => s.isDrawerOpen);
  const setDrawerOpen = useAppStore((s) => s.setDrawerOpen);
  const taskQueue = useAppStore((s) => s.taskQueue);
  const myWorks = useAppStore((s) => s.myWorks);
  const setPreviewWork = useAppStore((s) => s.setPreviewWork);
  const setSceneInput = useAppStore((s) => s.setSceneInput);
  const [subTab, setSubTab] = useState<DrawerTab>('completed');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const generatingTasks = taskQueue.filter(
    (t) => t.status === 'queued' || t.status === 'prompting' || t.status === 'generating'
  );

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    if (isDrawerOpen) window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isDrawerOpen, setDrawerOpen]);

  const handleRecreate = (work: WorkItem) => {
    setSceneInput(work.sceneText);
    setDrawerOpen(false);
    document.querySelector('section')?.scrollIntoView({ behavior: 'smooth' });
  };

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

  const handleClearAll = () => {
    if (!confirm('确定清除所有已完成的作品吗？此操作不可撤销。')) return;
    useAppStore.getState().myWorks.forEach((w) => useAppStore.getState().removeWork(w.id));
  };

  return (
    <AnimatePresence>
      {isDrawerOpen && (
        <>
          {/* Overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-[100] bg-black/30"
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
            className="fixed top-0 right-0 z-[101] h-full w-full md:w-[380px] bg-white shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between h-14 px-4 border-b border-[#f0f0f0] flex-shrink-0">
              <h2 className="text-base font-semibold text-[#1a1a1a]">我的出片</h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Sub tabs */}
            {generatingTasks.length > 0 && (
              <div className="flex gap-2 px-4 pt-3 pb-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setSubTab('generating')}
                  className={`px-4 py-1.5 rounded-full text-sm transition-colors
                    ${subTab === 'generating' ? 'bg-[#1a1a1a] text-white' : 'text-[#888] hover:bg-gray-100'}`}
                >
                  生成中
                  {generatingTasks.length > 0 && (
                    <span className="ml-1 text-xs">({generatingTasks.length})</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('completed')}
                  className={`px-4 py-1.5 rounded-full text-sm transition-colors
                    ${subTab === 'completed' ? 'bg-[#1a1a1a] text-white' : 'text-[#888] hover:bg-gray-100'}`}
                >
                  已完成
                </button>
              </div>
            )}

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-4 pb-8">
              {subTab === 'generating' && generatingTasks.length > 0 && (
                <div className="grid grid-cols-2 gap-3 mt-2">
                  {generatingTasks.map((task) => (
                    <ShimmerCard key={task.id} message={task.message || '正在出片中...'} progress={task.progress} />
                  ))}
                </div>
              )}

              {subTab === 'completed' && (
                <>
                  {myWorks.length > 0 && (
                    <div className="flex items-center justify-between mb-2">
                      {selectMode ? (
                        <>
                          <span className="text-xs text-[#86868b]">已选 {selectedIds.size} 张</span>
                          <div className="flex gap-2">
                            <button type="button" onClick={handleBatchDelete} disabled={selectedIds.size === 0}
                              className="text-xs text-red-400 hover:text-red-500 transition-colors disabled:opacity-30">
                              删除所选
                            </button>
                            <button type="button" onClick={() => { setSelectMode(false); setSelectedIds(new Set()); }}
                              className="text-xs text-[#afafb2] hover:text-[#86868b] transition-colors">
                              取消
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <span className="text-xs text-[#afafb2]">{myWorks.length} 张作品</span>
                          <div className="flex gap-2">
                            <button type="button" onClick={() => setSelectMode(true)}
                              className="text-xs text-[#afafb2] hover:text-[#86868b] transition-colors">
                              批量删除
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  {myWorks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#ccc" strokeWidth="1.2" className="mb-4">
                        <rect x="2" y="2" width="20" height="20" rx="3" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <polyline points="22 16 16 10 5 22" />
                      </svg>
                      <p className="text-sm text-[#999]">还没有作品</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 mt-2">
                      {myWorks.map((work) => (
                        <div
                          key={work.id}
                          className="relative rounded-xl overflow-hidden bg-[#f5f5f5] shadow-[0_1px_4px_rgba(0,0,0,0.06)] cursor-pointer group"
                          style={{ aspectRatio: '3/4' }}
                          onClick={() => { selectMode ? toggleSelect(work.id) : setPreviewWork(work); }}
                        >
                          {/* Checkbox overlay in select mode */}
                          {selectMode && (
                            <div className={`absolute top-2 left-2 z-10 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-colors
                              ${selectedIds.has(work.id) ? 'bg-[#0071e3] border-[#0071e3]' : 'bg-white/60 border-white'}`}>
                              {selectedIds.has(work.id) && (
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                              )}
                            </div>
                          )}
                          <div className={`absolute inset-0 bottom-[18%] ${selectMode && selectedIds.has(work.id) ? 'opacity-70' : ''}`}>
                            <Image
                              src={work.coverUrl}
                              alt={work.sceneText.slice(0, 12)}
                              fill
                              className="object-cover"
                              sizes="(max-width: 768px) 50vw, 190px"
                            />
                          </div>
                          <div className="absolute bottom-0 inset-x-0 h-[18%] bg-white flex items-center justify-between px-2.5">
                            <span className="text-xs text-[#666] truncate flex-1 mr-2">
                              {resolveDisplayName(work.sceneText)}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleRecreate(work); }}
                              className="text-xs font-medium text-[#1a1a1a] hover:underline whitespace-nowrap"
                            >
                              再拍一次
                            </button>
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
