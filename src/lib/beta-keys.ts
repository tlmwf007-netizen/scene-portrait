import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const KEYS_FILE = path.join(process.cwd(), '.beta-keys.json');

interface BetaKeyEntry {
  key: string;
  deviceFingerprint: string | null;
  createdAt: number;
  lastUsed: number;
  note: string;
}

let keysCache: BetaKeyEntry[] | null = null;
let cacheTime = 0;
const CACHE_TTL = 5000; // 5s cache

function readKeys(): BetaKeyEntry[] {
  const now = Date.now();
  if (keysCache && (now - cacheTime) < CACHE_TTL) return keysCache;
  try {
    if (!fs.existsSync(KEYS_FILE)) { keysCache = []; cacheTime = now; return []; }
    keysCache = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf-8'));
    cacheTime = now;
    return keysCache!;
  } catch {
    return keysCache || [];
  }
}

function writeKeys(keys: BetaKeyEntry[]) {
  fs.writeFileSync(KEYS_FILE, JSON.stringify(keys, null, 2));
  keysCache = keys;
  cacheTime = Date.now();
}

export function generateKey(): BetaKeyEntry {
  const key = 'ep-' + crypto.randomBytes(6).toString('hex');
  const entry: BetaKeyEntry = {
    key,
    deviceFingerprint: null,
    createdAt: Date.now(),
    lastUsed: 0,
    note: '',
  };
  const keys = readKeys();
  keys.push(entry);
  writeKeys(keys);
  return entry;
}

export function listKeys(): BetaKeyEntry[] {
  return readKeys().map((k) => ({ ...k, key: k.key }));
}

export function revokeKey(key: string): boolean {
  const keys = readKeys();
  const filtered = keys.filter((k) => k.key !== key);
  if (filtered.length === keys.length) return false;
  writeKeys(filtered);
  return true;
}

function deviceFingerprint(ip: string, ua: string): string {
  return crypto.createHash('sha256').update(`${ip}|${ua}`).digest('hex').slice(0, 16);
}

export function validateKey(key: string, ip: string, ua: string): { valid: boolean; reason?: string } {
  // Also check legacy BETA_KEYS env var
  const legacyKeys = (process.env.BETA_KEYS || '').split(',').map((k) => k.trim()).filter(Boolean);
  if (legacyKeys.includes(key)) return { valid: true };

  const keys = readKeys();
  const entry = keys.find((k) => k.key === key);
  if (!entry) return { valid: false, reason: '密钥无效' };

  const fp = deviceFingerprint(ip, ua);

  if (!entry.deviceFingerprint) {
    // First use — bind to this device
    entry.deviceFingerprint = fp;
    entry.lastUsed = Date.now();
    writeKeys(keys);
    return { valid: true };
  }

  if (entry.deviceFingerprint !== fp) {
    return { valid: false, reason: '该密钥已在其他设备上使用' };
  }

  // Update last used
  entry.lastUsed = Date.now();
  writeKeys(keys);
  return { valid: true };
}
