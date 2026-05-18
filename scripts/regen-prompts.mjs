import fs from 'fs';

const BASE = 'http://localhost:3000';

// Targets: ceremony (cultural clichés) + social-08 (Japanese stereotypes)
const TARGETS = [
  { pid: 'ceremony-01', text: '酒店宴会厅婚礼，水晶吊灯洒下暖白漫射光' },
  { pid: 'ceremony-02', text: '哥特式教堂中殿，彩窗玻璃投射红蓝金绿色光斑' },
  { pid: 'ceremony-03', text: '中式宴会厅婚礼，红灯笼矩阵从天花垂落形成暖红光海' },
  { pid: 'ceremony-04', text: '户外草坪婚礼，白玫瑰花拱与飘动的薄纱帷幔' },
  { pid: 'ceremony-05', text: '大学毕业典礼，学位帽抛向蓝天的定格瞬间' },
  { pid: 'ceremony-06', text: '生日派对，蛋糕上的蜡烛从下方照亮面部' },
  { pid: 'ceremony-07', text: '餐厅包间，玫瑰花瓣路径引导至烛光餐桌，戒指盒中钻戒折射微光' },
  { pid: 'ceremony-08', text: '除夕年夜饭，中式圆桌满摆年菜，红春联和福字在暖光中喜庆洋溢' },
  { pid: 'ceremony-09', text: '圣诞节客厅，圣诞树LED彩灯与壁炉火光交织' },
  { pid: 'social-08', text: '日式户外温泉，桧木浴池和竹林围合' },
];

async function genPrompt(sceneText) {
  const res = await fetch(`${BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sceneText, avatarUrl: null, ratio: '3:4' }),
  });
  if (!res.ok) throw new Error(`submit: ${res.status}`);
  const { taskId } = await res.json();
  
  // Poll for prompt
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const tf = `.tasks/${taskId}.json`;
    if (!fs.existsSync(tf)) continue;
    const t = JSON.parse(fs.readFileSync(tf, 'utf-8'));
    if (t.promptText) {
      // Cancel image generation
      try { await fetch(`${BASE}/api/generate/${taskId}/cancel`, { method: 'POST' }); } catch {}
      return t.promptText;
    }
    if (t.status === 'failed') throw new Error('prompt gen failed');
  }
  throw new Error('timeout');
}

async function main() {
  // Load existing prompts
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
  console.log(`\nUpdated ${updated}/${TARGETS.length} prompts`);
}
main().catch(console.error);
