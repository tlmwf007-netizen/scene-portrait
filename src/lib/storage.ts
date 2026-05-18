/* Safe localStorage wrapper — prevents all quota/corruption issues */

const MAX_SIZE = 4 * 1024 * 1024; // 4MB hard limit per key
const MAX_ITEMS = 20;

export function safeGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    // Auto-clean oversized data
    if (raw.length > MAX_SIZE) {
      console.warn(`[storage] ${key} too large (${(raw.length / 1024 / 1024).toFixed(1)}MB), clearing`);
      localStorage.removeItem(key);
      return fallback;
    }
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    return parsed as T;
  } catch {
    localStorage.removeItem(key);
    return fallback;
  }
}

export function safeSet(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    const json = JSON.stringify(value);
    if (json.length > MAX_SIZE) {
      console.warn(`[storage] ${key} refusing to store ${(json.length / 1024 / 1024).toFixed(1)}MB`);
      return;
    }
    localStorage.setItem(key, json);
  } catch {
    // Quota exceeded — clear and retry with fewer items
    console.warn(`[storage] quota exceeded for ${key}, trimming`);
    localStorage.removeItem(key);
    try {
      if (Array.isArray(value)) {
        const half = (value as unknown[]).slice(0, Math.max(1, Math.floor((value as unknown[]).length / 2)));
        localStorage.setItem(key, JSON.stringify(half));
      }
    } catch { /* give up */ }
  }
}

export function safeRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try { localStorage.removeItem(key); } catch {}
}

/* Avatar-specific — paths only, no data URLs */
export function saveAvatars(avatars: { url: string; createdAt: number }[]): void {
  const slim = avatars.slice(0, 10);
  safeSet('ap_avatars', slim);
}

export function loadAvatars(): { url: string; createdAt: number }[] {
  return safeGet<{ url: string; createdAt: number }[]>('ap_avatars', []);
}

/* Works-specific */
export function saveWorks(works: { id: string; sceneText: string; coverUrl: string; avatarUrl: string | null; ratio: string; createdAt: number }[]): void {
  // Ensure avatarUrl is never stored
  const clean = works.slice(0, MAX_ITEMS).map((w) => ({ ...w, avatarUrl: null }));
  safeSet('ap_works', clean);
}

export function loadWorks(): { id: string; sceneText: string; coverUrl: string; avatarUrl: string | null; ratio: string; createdAt: number }[] {
  const list = safeGet<{ id: string; sceneText: string; coverUrl: string; avatarUrl: string | null; ratio: string; createdAt: number }[]>('ap_works', []);
  // Strip avatarUrl from any existing data
  return list.map((w) => ({ ...w, avatarUrl: null }));
}
