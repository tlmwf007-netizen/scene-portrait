import fs from 'fs';

const BASE = 'http://localhost:3000';

const TARGETS = [
  { pid: 'travel-01', text: '巴黎左岸双叟咖啡馆靠窗座位，午后暖阳洒入' },
  { pid: 'travel-02', text: '巴厘岛乌鲁瓦图悬崖海滩，印度洋蓝绿渐变' },
  { pid: 'travel-03', text: '京都岚山红叶季的古寺庭园，朱红廊柱与金黄枫叶' },
  { pid: 'travel-04', text: '冰岛荒野上空舞动的北极光，绿色和紫色光带在星空中蜿蜒' },
  { pid: 'travel-05', text: '瑞士阿尔卑斯山麓的雪中小镇，木屋炊烟与雪山尖峰' },
  { pid: 'travel-06', text: '迪拜沙漠日落时分，金色沙丘脊线如丝绸延伸' },
  { pid: 'travel-07', text: '威尼斯叹息桥横跨窄运河，白色石灰岩巴洛克雕刻在侧光下清晰' },
  { pid: 'travel-08', text: '埃及金字塔落日' },
  { pid: 'travel-09', text: '圣托里尼蓝顶白墙教堂，爱琴海深蓝渐变背景' },
];

async function genPrompt(sceneText) {
  const res = await fetch(`${BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sceneText, avatarUrl: null, ratio: '3:4' }),
  });
  if (!res.ok) throw new Error(`submit: ${res.status}`);
  const { taskId } = await res.json();

  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const tf = `.tasks/${taskId}.json`;
    if (!fs.existsSync(tf)) continue;
    const t = JSON.parse(fs.readFileSync(tf, 'utf-8'));
    if (t.promptText) {
      try { await fetch(`${BASE}/api/generate/${taskId}/cancel`, { method: 'POST' }); } catch {}
      return t.promptText;
    }
    if (t.status === 'failed') throw new Error('prompt gen failed');
  }
  throw new Error('timeout');
}

async function main() {
  const existing = JSON.parse(fs.readFileSync('scripts/preset-prompts.json', 'utf-8'));
  let updated = 0;

  for (let i = 0; i < TARGETS.length; i++) {
    const t = TARGETS[i];
    const label = `[${i + 1}/${TARGETS.length}] ${t.pid}`;
    try {
      process.stdout.write(`${label} ... `);
      const prompt = await genPrompt(t.text);
      existing[t.pid] = prompt;
      updated++;
      console.log(`OK (${prompt.length} chars)`);
    } catch (err) {
      console.log(`FAIL: ${err.message}`);
    }
    if (i < TARGETS.length - 1) await new Promise(r => setTimeout(r, 1000));
  }

  fs.writeFileSync('scripts/preset-prompts.json', JSON.stringify(existing, null, 2));
  console.log(`\nUpdated ${updated}/${TARGETS.length} travel prompts`);
}
main().catch(console.error);
