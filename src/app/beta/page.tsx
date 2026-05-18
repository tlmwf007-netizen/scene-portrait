'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';

function BetaForm() {
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason');
  const [input, setInput] = useState('');
  const [error, setError] = useState(reason || '');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async () => {
    const key = input.trim();
    if (!key) return;
    setChecking(true);
    setError('');
    try {
      const res = await fetch('/api/beta/verify', { headers: { 'x-beta-key': key } });
      const data = await res.json();
      if (data.valid) {
        document.cookie = `everypic_beta_key=${key}; path=/; max-age=${365 * 24 * 60 * 60}; SameSite=Lax`;
        window.location.href = '/';
      } else {
        setError(data.reason || '密钥无效，请重试');
        setChecking(false);
      }
    } catch {
      setError('网络错误，请稍后重试');
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06060b] flex flex-col items-center justify-center px-5">
      <h1 className="text-2xl font-bold text-white mb-2">随片 EveryPic</h1>
      <p className="text-sm text-white/40 mb-8">内测阶段，请输入 Beta 密钥</p>
      <div className="flex items-center gap-2">
        <input type="text" value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSubmit(); }}
          placeholder="输入密钥" disabled={checking} autoFocus
          className="w-48 px-4 py-2.5 rounded-xl bg-white/[0.08] border border-white/10 text-white text-sm outline-none focus:border-[#0071e3] transition-colors disabled:opacity-30" />
        <button type="button" onClick={handleSubmit} disabled={checking || !input.trim()}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0071e3] to-[#5e5ce6] text-white text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50">
          {checking ? '验证中...' : '进入'}
        </button>
      </div>
      {error && <p className="text-xs text-red-400 mt-3">{error}</p>}
    </div>
  );
}

export default function BetaPage() {
  return <Suspense><BetaForm /></Suspense>;
}
