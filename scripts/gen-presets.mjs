/**
 * Batch generate preset cover images — sequential, one at a time.
 * The 即梦 API only allows 1 concurrent generation task per account.
 * Run with: node scripts/gen-presets.mjs
 */
import fs from 'fs';
import path from 'path';

const BASE = 'http://localhost:3000';

const PRESETS = [
  // travel
  { id: 'travel-01', text: '巴黎左岸双叟咖啡馆靠窗座位，午后暖阳洒入' },
  { id: 'travel-02', text: '巴厘岛乌鲁瓦图悬崖海滩，印度洋蓝绿渐变' },
  { id: 'travel-03', text: '京都岚山红叶季的古寺庭园，朱红廊柱与金黄枫叶' },
  { id: 'travel-04', text: '冰岛荒野上空舞动的北极光，绿色和紫色光带在星空中蜿蜒' },
  { id: 'travel-05', text: '瑞士阿尔卑斯山麓的雪中小镇，木屋炊烟与雪山尖峰' },
  { id: 'travel-06', text: '迪拜沙漠日落时分，金色沙丘脊线如丝绸延伸' },
  { id: 'travel-07', text: '威尼斯叹息桥横跨窄运河，白色石灰岩巴洛克雕刻在侧光下清晰' },
  { id: 'travel-08', text: '埃及金字塔落日' },
  { id: 'travel-09', text: '圣托里尼蓝顶白墙教堂，爱琴海深蓝渐变背景' },
  // ceremony
  { id: 'ceremony-01', text: '酒店宴会厅婚礼，水晶吊灯洒下暖白漫射光' },
  { id: 'ceremony-02', text: '哥特式教堂中殿，彩窗玻璃投射红蓝金绿色光斑' },
  { id: 'ceremony-03', text: '中式宴会厅婚礼，红灯笼矩阵从天花垂落形成暖红光海' },
  { id: 'ceremony-04', text: '户外草坪婚礼，白玫瑰花拱与飘动的薄纱帷幔' },
  { id: 'ceremony-05', text: '大学毕业典礼，学位帽抛向蓝天的定格瞬间' },
  { id: 'ceremony-06', text: '生日派对，蛋糕上的蜡烛从下方照亮面部' },
  { id: 'ceremony-07', text: '餐厅包间，玫瑰花瓣路径引导至烛光餐桌，戒指盒中钻戒折射微光' },
  { id: 'ceremony-08', text: '除夕年夜饭，中式圆桌满摆年菜，红春联和福字在暖光中喜庆洋溢' },
  { id: 'ceremony-09', text: '圣诞节客厅，圣诞树LED彩灯与壁炉火光交织' },
  // career
  { id: 'career-01', text: '现代办公室，整面落地玻璃幕墙透入柔和天光' },
  { id: 'career-02', text: '高层独立办公室，落地窗框入城市天际线' },
  { id: 'career-03', text: '高挑天窗画室，北向自然光从上方柔和洒落' },
  { id: 'career-04', text: '古老图书馆，深色木质书架从地面延伸至天花' },
  { id: 'career-05', text: '电视台演播室，天花桁架柔光箱阵列提供均匀光' },
  { id: 'career-06', text: '法庭，深色木质护墙板和高背法官椅' },
  { id: 'career-07', text: '现代化手术室，无影灯均匀白光照明' },
  { id: 'career-08', text: '精品咖啡馆吧台，意式咖啡机不锈钢机身折射暖光' },
  { id: 'career-09', text: '工业风设计工作室，天窗光和裸露砖墙' },
  // social
  { id: 'social-01', text: '酒吧吧台，霓虹灯管在墙面弯折成粉紫和橙红几何图形' },
  { id: 'social-02', text: '高层屋顶露台，蓝调时刻城市天际线建筑剪影' },
  { id: 'social-03', text: '花园草坪野餐，格纹野餐垫上藤编篮和法棍面包' },
  { id: 'social-04', text: '高级餐厅夜景窗边，桌面烛光从下方形成暖光阵列' },
  { id: 'social-05', text: '夜市街巷，灯泡串从摊位顶棚悬垂形成暖光阵列' },
  { id: 'social-06', text: '独立书店阅读区，深色木质书架书脊色谱延伸至天花' },
  { id: 'social-07', text: '户外音乐节，舞台桁架灯光矩阵投射彩色光束穿透暗场' },
  { id: 'social-08', text: '日式户外温泉，桧木浴池和竹林围合' },
  { id: 'social-09', text: '老城梧桐树荫街道，烘焙店橱窗暖黄灯光透出' },
];

async function submit(text) {
  const res = await fetch(`${BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sceneText: text, avatarUrl: null, ratio: '3:4' }),
  });
  if (!res.ok) throw new Error(`submit: ${res.status}`);
  const data = await res.json();
  return data.taskId;
}

async function pollStatus(taskId) {
  const res = await fetch(`${BASE}/api/generate/${taskId}/status`);
  if (!res.ok) throw new Error(`poll: ${res.status}`);
  return res.json();
}

async function processOne(preset, index, total) {
  const label = `[${index}/${total}] ${preset.id}`;
  const dst = path.join('public', 'presets', `${preset.id}.jpg`);

  try {
    process.stdout.write(`${label} submitting...`);
    const taskId = await submit(preset.text);
    process.stdout.write(` ${taskId} `);

    for (let i = 0; i < 90; i++) {
      await new Promise(r => setTimeout(r, 3000));
      const s = await pollStatus(taskId);

      if (s.status === 'completed' && s.resultUrl) {
        console.log(`DONE (${(s.resultUrl || '').split('/').pop()})`);
        const src = path.join('public', s.resultUrl);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dst);
        }
        return { ...preset, ok: true };
      }
      if (s.status === 'failed' || s.status === 'cancelled') {
        console.log(`FAILED: ${s.message}`);
        return { ...preset, ok: false };
      }
      if (i % 3 === 0) process.stdout.write(`.`);
    }
    console.log('TIMEOUT');
    return { ...preset, ok: false };
  } catch (err) {
    console.log(`ERROR: ${err.message}`);
    return { ...preset, ok: false };
  }
}

async function main() {
  console.log(`Generating ${PRESETS.length} preset covers (sequential)...\n`);

  const results = [];
  for (let i = 0; i < PRESETS.length; i++) {
    const r = await processOne(PRESETS[i], i + 1, PRESETS.length);
    results.push(r);
    // 3s gap before next
    if (i < PRESETS.length - 1) {
      await new Promise(r => setTimeout(r, 3000));
    }
  }

  const ok = results.filter(r => r.ok);
  const fail = results.filter(r => !r.ok);

  console.log(`\n=== DONE: ${ok.length}/${PRESETS.length} ===`);
  if (fail.length > 0) {
    console.log('Failed:');
    fail.forEach(f => console.log(`  ${f.id}`));
  }
}

main().catch(console.error);
