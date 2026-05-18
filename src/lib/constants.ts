import type { TabKey } from '@/types';

export const TAB_ORDER: TabKey[] = ['all', 'travel', 'ceremony', 'career', 'social'];

export const TAB_LABELS: Record<TabKey, string> = {
  mine: '我的出片',
  all: '全部',
  travel: '旅行',
  ceremony: '仪式',
  career: '职业',
  social: '社交',
};

export const SCENE_CATEGORIES: Record<TabKey, string> = {
  mine: '',
  all: '',
  travel: 'travel',
  ceremony: 'ceremony',
  career: 'career',
  social: 'social',
};

export const MAX_SCENE_LENGTH = 100;
export const MAX_AVATAR_SIZE_MB = 20;
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_WORKS_STORED = 50;
export const STORAGE_KEY_WORKS = 'ap_works';
export const STORAGE_KEY_TAB = 'ap_last_tab';

export const POLL_INTERVAL_MS = 2000;
export const GENERATE_TIMEOUT_MS = 120_000;
