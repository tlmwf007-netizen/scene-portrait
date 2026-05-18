const BASE = '/api';

const AUTH_TOKEN = process.env.NEXT_PUBLIC_API_AUTH_TOKEN || '';

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (AUTH_TOKEN) headers['Authorization'] = `Bearer ${AUTH_TOKEN}`;
  // Send beta key if available
  if (typeof window !== 'undefined') {
    const betaKey = localStorage.getItem('everypic_beta_key');
    if (betaKey) headers['x-beta-key'] = betaKey;
  }
  return headers;
}

export async function uploadAvatar(file: File): Promise<{ url: string }> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${BASE}/upload/avatar`, { method: 'POST', body: form, headers: authHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'UPLOAD_FAILED' }));
    throw new Error(err.message || '上传失败');
  }
  return res.json();
}

export async function requestGenerate(params: {
  sceneText: string;
  avatarUrl: string | null;
  ratio: string;
  weddingStyle: 'chinese' | 'western' | null;
  promptText?: string;
}): Promise<{ taskId: string }> {
  const res = await fetch(`${BASE}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'GENERATE_FAILED' }));
    throw err;
  }
  return res.json();
}

export async function cancelGeneration(taskId: string): Promise<void> {
  await fetch(`${BASE}/generate/${taskId}/cancel`, { method: 'POST', headers: authHeaders() });
}

export async function getTaskStatus(
  taskId: string
): Promise<{
  status: 'queued' | 'prompting' | 'generating' | 'completed' | 'failed' | 'cancelled';
  resultUrl: string | null;
  progress: number;
  message: string;
  estimatedSeconds: number;
}> {
  const res = await fetch(`${BASE}/generate/${taskId}/status`, { headers: authHeaders() });
  if (!res.ok) throw new Error('查询失败');
  return res.json();
}

export async function getWorks(page = 1, pageSize = 20): Promise<{
  works: {
    id: string;
    sceneText: string;
    resultUrl: string;
    ratio: string;
    createdAt: number;
  }[];
  total: number;
}> {
  const res = await fetch(`${BASE}/works?page=${page}&pageSize=${pageSize}`, { headers: authHeaders() });
  if (!res.ok) throw new Error('获取作品失败');
  return res.json();
}
