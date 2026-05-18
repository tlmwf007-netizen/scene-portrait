'use client';

import { useState, useCallback, useEffect } from 'react';

interface BetaKeyEntry {
  key: string;
  deviceFingerprint: string | null;
  createdAt: number;
  lastUsed: number;
  note: string;
}

function KeyManager({ password }: { password: string }) {
  const [keys, setKeys] = useState<BetaKeyEntry[]>([]);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState('');

  const fetchKeys = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/keys', { headers: { 'x-admin-password': password } });
      if (res.ok) {
        const data = await res.json();
        setKeys(data.keys || []);
      }
    } catch {}
  }, [password]);

  useEffect(() => { fetchKeys(); }, [fetchKeys]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await fetch('/api/admin/keys', {
        method: 'POST',
        headers: { 'x-admin-password': password, 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        await fetchKeys();
        try { navigator.clipboard.writeText(data.key.key); } catch {}
        setCopied(data.key.key);
        setTimeout(() => setCopied(''), 3000);
      }
    } catch {}
    setGenerating(false);
  };

  const handleRevoke = async (key: string) => {
    if (!confirm(`确定撤销密钥 ${key} 吗？`)) return;
    await fetch('/api/admin/keys', {
      method: 'DELETE',
      headers: { 'x-admin-password': password, 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    fetchKeys();
  };

  return (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-white/50">Beta 密钥管理</h2>
        <button onClick={handleGenerate} disabled={generating}
          className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#0071e3] to-[#5e5ce6] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity">
          {generating ? '生成中...' : '生成新密钥'}
        </button>
      </div>
      {copied && (
        <div className="mb-3 p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs">
          新密钥已复制到剪贴板：<code className="font-mono">{copied}</code>
        </div>
      )}
      {keys.length === 0 ? (
        <p className="text-xs text-white/15">暂无密钥，点击上方按钮生成</p>
      ) : (
        <div className="bg-white/[0.04] rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/[0.06]">
                <th className="text-left py-3 px-4 text-white/30 font-normal">密钥</th>
                <th className="text-left py-3 px-4 text-white/30 font-normal">设备</th>
                <th className="text-right py-3 px-4 text-white/30 font-normal">创建时间</th>
                <th className="text-right py-3 px-4 text-white/30 font-normal">最近使用</th>
                <th className="text-right py-3 px-4 text-white/30 font-normal">操作</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.key} className="border-b border-white/[0.03]">
                  <td className="py-3 px-4 font-mono text-xs">{k.key}</td>
                  <td className="py-3 px-4 text-xs">
                    {k.deviceFingerprint ? (
                      <span className="text-green-400/60">已绑定</span>
                    ) : (
                      <span className="text-amber-400/60">待激活</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right text-white/30 text-xs">{new Date(k.createdAt).toLocaleString('zh-CN')}</td>
                  <td className="py-3 px-4 text-right text-white/30 text-xs">{k.lastUsed ? new Date(k.lastUsed).toLocaleString('zh-CN') : '-'}</td>
                  <td className="py-3 px-4 text-right">
                    <button onClick={() => handleRevoke(k.key)}
                      className="text-xs text-red-400/60 hover:text-red-400 transition-colors">撤销</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface UsageStats {
  totalGenerations: number;
  totalCompleted: number;
  totalFailed: number;
  totalPromptChars: number;
  byKey: Record<string, { count: number; completed: number; failed: number; lastUsed: number }>;
  daily: Record<string, { count: number; completed: number }>;
  recent: Array<{ betaKey: string; sceneText: string; status: string; resultUrl: string | null; timestamp: number }>;
}

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [pw, setPw] = useState('');
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchStats = useCallback(async (password: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/stats', { headers: { 'x-admin-password': password } });
      const data = await res.json();
      if (res.status === 401 || data.error) {
        setError('密码错误');
        setAuthed(false);
      } else {
        setStats(data);
        setAuthed(true);
      }
    } catch {
      setError('加载失败，请检查网络');
    }
    setLoading(false);
  }, []);

  const handleLogin = () => {
    if (!pw.trim()) return;
    fetchStats(pw.trim());
  };

  if (!authed) {
    return (
      <div className="min-h-screen bg-[#06060b] flex flex-col items-center justify-center px-5">
        <h1 className="text-xl font-bold text-white mb-4">管理后台</h1>
        <div className="flex items-center gap-2">
          <input type="password" value={pw}
            onChange={(e) => setPw(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleLogin(); }}
            placeholder="管理员密码" autoFocus
            className="w-48 px-4 py-2.5 rounded-xl bg-white/[0.08] border border-white/10 text-white text-sm outline-none focus:border-[#0071e3]" />
          <button onClick={handleLogin} disabled={loading}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0071e3] to-[#5e5ce6] text-white text-sm font-semibold disabled:opacity-50">
            {loading ? '验证中...' : '进入'}
          </button>
        </div>
        {error && <p className="text-xs text-red-400 mt-3">{error}</p>}
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen bg-[#06060b] flex items-center justify-center">
        <svg className="animate-spin h-6 w-6 text-white/20" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-15" />
          <path d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4z" fill="currentColor" className="opacity-50" />
        </svg>
      </div>
    );
  }

  const estimatedCost = ((stats.totalPromptChars / 1000) * 0.00014 + stats.totalCompleted * 0.004).toFixed(2);

  return (
    <div className="min-h-screen bg-[#06060b] text-white p-5 md:p-10">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-xl font-bold">管理后台</h1>
          <button onClick={() => fetchStats(pw)} disabled={loading}
            className="text-sm text-white/40 hover:text-white transition-colors">
            {loading ? '刷新中...' : '刷新'}
          </button>
        </div>

        {/* Beta Key Management */}
        <KeyManager password={pw} />

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
          {[
            { label: '总生成次数', value: stats.totalGenerations },
            { label: '成功', value: stats.totalCompleted, color: 'text-green-400' },
            { label: '失败', value: stats.totalFailed, color: 'text-red-400' },
            { label: '预估费用', value: `$${estimatedCost}`, color: 'text-amber-400' },
          ].map((card) => (
            <div key={card.label} className="bg-white/[0.04] rounded-xl p-4">
              <p className="text-xs text-white/30 mb-1">{card.label}</p>
              <p className={`text-2xl font-bold ${card.color || 'text-white'}`}>{card.value}</p>
            </div>
          ))}
        </div>

        <div className="mb-8">
          <h2 className="text-sm font-semibold text-white/50 mb-3">按密钥统计</h2>
          <div className="bg-white/[0.04] rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  <th className="text-left py-3 px-4 text-white/30 font-normal">密钥</th>
                  <th className="text-right py-3 px-4 text-white/30 font-normal">总数</th>
                  <th className="text-right py-3 px-4 text-white/30 font-normal">成功</th>
                  <th className="text-right py-3 px-4 text-white/30 font-normal">失败</th>
                  <th className="text-right py-3 px-4 text-white/30 font-normal">最近使用</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(stats.byKey).sort(([,a], [,b]) => b.lastUsed - a.lastUsed).map(([key, data]) => (
                  <tr key={key} className="border-b border-white/[0.03]">
                    <td className="py-3 px-4 font-mono text-xs">{key}</td>
                    <td className="py-3 px-4 text-right">{data.count}</td>
                    <td className="py-3 px-4 text-right text-green-400">{data.completed}</td>
                    <td className="py-3 px-4 text-right text-red-400">{data.failed}</td>
                    <td className="py-3 px-4 text-right text-white/30 text-xs">{new Date(data.lastUsed).toLocaleString('zh-CN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mb-8">
          <h2 className="text-sm font-semibold text-white/50 mb-3">每日统计</h2>
          <div className="bg-white/[0.04] rounded-xl p-4">
            <div className="flex items-end gap-1 h-32">
              {Object.entries(stats.daily).sort(([a], [b]) => a.localeCompare(b)).slice(-30).map(([day, data]) => {
                const maxCount = Math.max(...Object.values(stats.daily).map(d => d.count), 1);
                const h = (data.count / maxCount) * 100;
                return (
                  <div key={day} className="flex-1 flex flex-col items-center gap-1" title={`${day}: ${data.count}次`}>
                    <span className="text-[10px] text-white/20">{data.count}</span>
                    <div className="w-full bg-[#0071e3]/60 rounded-sm" style={{ height: `${Math.max(h, 2)}%` }} />
                    <span className="text-[9px] text-white/20">{day.slice(5)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-white/50 mb-3">最近生成</h2>
          <div className="bg-white/[0.04] rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  <th className="text-left py-3 px-4 text-white/30 font-normal">时间</th>
                  <th className="text-left py-3 px-4 text-white/30 font-normal">密钥</th>
                  <th className="text-left py-3 px-4 text-white/30 font-normal">场景</th>
                  <th className="text-left py-3 px-4 text-white/30 font-normal">结果</th>
                  <th className="text-right py-3 px-4 text-white/30 font-normal">状态</th>
                </tr>
              </thead>
              <tbody>
                {stats.recent.map((r, i) => (
                  <tr key={i} className="border-b border-white/[0.03]">
                    <td className="py-3 px-4 text-white/30 text-xs whitespace-nowrap">{new Date(r.timestamp).toLocaleString('zh-CN')}</td>
                    <td className="py-3 px-4 font-mono text-xs">{r.betaKey}</td>
                    <td className="py-3 px-4 text-xs truncate max-w-[150px]">{r.sceneText}</td>
                    <td className="py-3 px-4">
                      {r.resultUrl ? (
                        <a href={r.resultUrl} target="_blank" rel="noreferrer">
                          <img src={r.resultUrl} alt="" className="w-12 h-16 object-cover rounded-md hover:ring-1 hover:ring-white/30 transition-all" />
                        </a>
                      ) : (
                        <span className="text-white/15 text-xs">-</span>
                      )}
                    </td>
                    <td className={`py-3 px-4 text-right text-xs ${r.status === 'completed' ? 'text-green-400' : 'text-red-400'}`}>{r.status === 'completed' ? '成功' : '失败'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
