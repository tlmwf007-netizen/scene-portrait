import fs from 'fs';
import path from 'path';

const USAGE_DIR = path.join(process.cwd(), '.usage');

export interface UsageEntry {
  betaKey: string;
  sceneText: string;
  promptLength: number;
  status: 'completed' | 'failed' | 'cancelled';
  resultUrl: string | null;
  elapsedMs: number;
  timestamp: number;
  usedPreset: boolean;
}

export function logUsage(entry: UsageEntry) {
  if (!fs.existsSync(USAGE_DIR)) fs.mkdirSync(USAGE_DIR, { recursive: true });
  const id = `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  fs.writeFileSync(path.join(USAGE_DIR, `${id}.json`), JSON.stringify(entry));
}

export interface UsageStats {
  totalGenerations: number;
  totalCompleted: number;
  totalFailed: number;
  totalPromptChars: number;
  byKey: Record<string, { count: number; completed: number; failed: number; lastUsed: number }>;
  daily: Record<string, { count: number; completed: number }>;
  recent: Array<{ betaKey: string; sceneText: string; status: string; resultUrl: string | null; timestamp: number }>;
}

export function getUsageStats(): UsageStats {
  const stats: UsageStats = {
    totalGenerations: 0,
    totalCompleted: 0,
    totalFailed: 0,
    totalPromptChars: 0,
    byKey: {},
    daily: {},
    recent: [],
  };

  if (!fs.existsSync(USAGE_DIR)) return stats;

  const files = fs.readdirSync(USAGE_DIR).filter((f) => f.endsWith('.json'));
  const entries: UsageEntry[] = [];

  for (const file of files) {
    try {
      const entry: UsageEntry = JSON.parse(fs.readFileSync(path.join(USAGE_DIR, file), 'utf-8'));
      entries.push(entry);
    } catch {
      // Skip corrupt files
    }
  }

  entries.sort((a, b) => b.timestamp - a.timestamp);
  stats.recent = entries.slice(0, 50).map((e) => ({
    betaKey: e.betaKey,
    sceneText: e.sceneText.slice(0, 30),
    status: e.status,
    resultUrl: e.resultUrl,
    timestamp: e.timestamp,
  }));

  for (const e of entries) {
    stats.totalGenerations++;
    if (e.status === 'completed') stats.totalCompleted++;
    if (e.status === 'failed') stats.totalFailed++;
    stats.totalPromptChars += e.promptLength || 0;

    // By key
    const key = e.betaKey || 'unknown';
    if (!stats.byKey[key]) stats.byKey[key] = { count: 0, completed: 0, failed: 0, lastUsed: 0 };
    stats.byKey[key].count++;
    if (e.status === 'completed') stats.byKey[key].completed++;
    if (e.status === 'failed') stats.byKey[key].failed++;
    if (e.timestamp > stats.byKey[key].lastUsed) stats.byKey[key].lastUsed = e.timestamp;

    // Daily
    const day = new Date(e.timestamp).toISOString().slice(0, 10);
    if (!stats.daily[day]) stats.daily[day] = { count: 0, completed: 0 };
    stats.daily[day].count++;
    if (e.status === 'completed') stats.daily[day].completed++;
  }

  return stats;
}
