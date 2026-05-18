import type { AvatarImage, GalleryItem, TabKey, TaskItem, WorkItem } from '@/types';
import { STORAGE_KEY_TAB } from '@/lib/constants';
import { saveWorks, loadWorks, safeSet } from '@/lib/storage';
import { create } from 'zustand';

interface AppState {
  avatarImage: AvatarImage;
  setAvatarImage: (avatar: Partial<AvatarImage>) => void;
  removeAvatar: () => void;

  sceneInput: string;
  setSceneInput: (text: string) => void;

  activeTab: TabKey;
  setActiveTab: (tab: TabKey) => void;
  initActiveTab: () => void;

  taskQueue: TaskItem[];
  generatingCount: number;
  addTask: (task: TaskItem) => void;
  updateTask: (id: string, update: Partial<TaskItem>) => void;
  removeTask: (id: string) => void;
  completeTask: (taskId: string) => void;

  myWorks: WorkItem[];
  addWork: (work: WorkItem) => void;
  removeWork: (id: string) => void;
  loadWorks: () => void;

  isDrawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  previewWork: GalleryItem | null;
  setPreviewWork: (work: GalleryItem | null) => void;
  isAnimating: boolean;
  setAnimating: (animating: boolean) => void;

  avatarPanelOpen: boolean;
  setAvatarPanelOpen: (open: boolean) => void;

  showStickyTabs: boolean;
  setShowStickyTabs: (show: boolean) => void;

  drawerDefaultTab: 'works' | 'avatar';
  setDrawerDefaultTab: (tab: 'works' | 'avatar') => void;
}

const emptyAvatar: AvatarImage = {
  file: null, previewUrl: null, uploadStatus: 'idle', uploadedUrl: null,
};

function countActive(tasks: TaskItem[]): number {
  return tasks.filter((t) => t.status === 'queued' || t.status === 'prompting' || t.status === 'generating').length;
}

export const useAppStore = create<AppState>((set) => ({
  avatarImage: { ...emptyAvatar },
  setAvatarImage: (partial) => set((s) => ({ avatarImage: { ...s.avatarImage, ...partial } })),
  removeAvatar: () => set({ avatarImage: { ...emptyAvatar } }),

  sceneInput: '',
  setSceneInput: (text) => set({ sceneInput: text }),

  activeTab: 'all',
  setActiveTab: (tab) => { set({ activeTab: tab }); safeSet(STORAGE_KEY_TAB, tab); },
  initActiveTab: () => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TAB) as TabKey | null;
      if (saved && ['mine', 'all', 'travel', 'ceremony', 'career', 'social'].includes(saved)) set({ activeTab: saved });
    } catch {}
  },

  taskQueue: [], generatingCount: 0,
  addTask: (task) => set((s) => ({ taskQueue: [...s.taskQueue, task], generatingCount: s.generatingCount + 1 })),
  updateTask: (id, update) => set((s) => {
    const queue = s.taskQueue.map((t) => (t.id === id ? { ...t, ...update } : t));
    return { taskQueue: queue, generatingCount: countActive(queue) };
  }),
  removeTask: (id) => set((s) => {
    const queue = s.taskQueue.filter((t) => t.id !== id);
    return { taskQueue: queue, generatingCount: countActive(queue) };
  }),
  completeTask: (taskId) => set((s) => {
    const queue = s.taskQueue.filter((t) => t.id !== taskId);
    return { taskQueue: queue, generatingCount: countActive(queue) };
  }),

  myWorks: [],
  addWork: (work) => set((s) => {
    const clean = { ...work, avatarUrl: null }; // Never store avatarUrl
    const works = [clean, ...s.myWorks];
    saveWorks(works);
    return { myWorks: works };
  }),
  removeWork: (id) => set((s) => {
    const works = s.myWorks.filter((w) => w.id !== id);
    saveWorks(works);
    return { myWorks: works };
  }),
  loadWorks: () => set({ myWorks: loadWorks() }),

  isDrawerOpen: false,
  setDrawerOpen: (open) => set({ isDrawerOpen: open }),
  previewWork: null,
  setPreviewWork: (work) => set({ previewWork: work }),
  isAnimating: false,
  setAnimating: (animating) => set({ isAnimating: animating }),

  avatarPanelOpen: false,
  setAvatarPanelOpen: (open) => set({ avatarPanelOpen: open }),

  showStickyTabs: false,
  setShowStickyTabs: (show) => set({ showStickyTabs: show }),

  drawerDefaultTab: 'works',
  setDrawerDefaultTab: (tab) => set({ drawerDefaultTab: tab }),
}));
