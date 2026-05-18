import fs from 'fs';
import path from 'path';

const BASE = 'http://localhost:3000';

async function submit(sceneText, promptText) {
  const res = await fetch(`${BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sceneText, avatarUrl: null, ratio: '3:4', promptText }),
  });
  if (!res.ok) throw new Error(`submit: ${res.status}`);
  return (await res.json()).taskId;
}

async function pollStatus(taskId) {
  const res = await fetch(`${BASE}/api/generate/${taskId}/status`);
  if (!res.ok) throw new Error(`poll: ${res.status}`);
  return res.json();
}

async function genOne(pid, sceneText, promptText, index, total) {
  const label = `[${index}/${total}] ${pid}`;
  const dst = path.join('public', 'presets', `${pid}.jpg`);
  try {
    process.stdout.write(`${label} ... `);
    const taskId = await submit(sceneText, promptText);
    for (let i = 0; i < 90; i++) {
      await new Promise(r => setTimeout(r, 3000));
      const s = await pollStatus(taskId);
      if (s.status === 'completed' && s.resultUrl) {
        const src = path.join('public', s.resultUrl);
        if (fs.existsSync(src)) { fs.copyFileSync(src, dst); }
        console.log(`OK`);
        return true;
      }
      if (s.status === 'failed' || s.status === 'cancelled') { console.log(`FAILED`); return false; }
    }
    console.log(`TIMEOUT`);
    return false;
  } catch (err) { console.log(`ERROR: ${err.message}`); return false; }
}

async function main() {
  const presets = JSON.parse(fs.readFileSync('src/data/presetCases.ts'.replace('src/data', 'src/data'), 'utf-8')
    .match(/sceneName: '([^']+)'.*?sceneText: '([^']+)'.*?promptText: `([^`]+)`/gs)
    ?.map(m => {
      const [_, name, text, prompt] = m.match(/sceneName: '([^']+)'.*?sceneText: '([^']+)'.*?promptText: `([^`]+)`/s) || [];
      return { name, text, prompt };
    }) || []);
  
  // Read from JSON instead
  const prompts = JSON.parse(fs.readFileSync('scripts/preset-prompts.json', 'utf-8'));
  
  // Build preset list manually  
  const list = [
    { pid: 'travel-01', text: '巴黎左岸双叟咖啡馆靠窗座位，午后暖阳洒入' },
    { pid: 'travel-02', text: '巴厘岛乌鲁瓦图悬崖海滩，印度洋蓝绿渐变' },
    { pid: 'travel-03', text: '京都岚山红叶季的古寺庭园，朱红廊柱与金黄枫叶' },
    { pid: 'travel-04', text: '冰岛荒野上空舞动的北极光，绿色和紫色光带在星空中蜿蜒' },
    { pid: 'travel-05', text: '瑞士阿尔卑斯山麓的雪中小镇，木屋炊烟与雪山尖峰' },
    { pid: 'travel-06', text: '迪拜沙漠日落时分，金色沙丘脊线如丝绸延伸' },
    { pid: 'travel-07', text: '威尼斯叹息桥横跨窄运河，白色石灰岩巴洛克雕刻在侧光下清晰' },
    { pid: 'travel-08', text: '埃及金字塔落日' },
    { pid: 'travel-09', text: '圣托里尼蓝顶白墙教堂，爱琴海深蓝渐变背景' },
    { pid: 'ceremony-01', text: '酒店宴会厅婚礼，水晶吊灯洒下暖白漫射光' },
    { pid: 'ceremony-02', text: '哥特式教堂中殿，彩窗玻璃投射红蓝金绿色光斑' },
    { pid: 'ceremony-03', text: '中式宴会厅婚礼，红灯笼矩阵从天花垂落形成暖红光海' },
    { pid: 'ceremony-04', text: '户外草坪婚礼，白玫瑰花拱与飘动的薄纱帷幔' },
    { pid: 'ceremony-05', text: '大学毕业典礼，学位帽抛向蓝天的定格瞬间' },
    { pid: 'ceremony-06', text: '生日派对，蛋糕上的蜡烛从下方照亮面部' },
    { pid: 'ceremony-07', text: '餐厅包间，玫瑰花瓣路径引导至烛光餐桌，戒指盒中钻戒折射微光' },
    { pid: 'ceremony-08', text: '除夕年夜饭，中式圆桌满摆年菜，红春联和福字在暖光中喜庆洋溢' },
    { pid: 'ceremony-09', text: '圣诞节客厅，圣诞树LED彩灯与壁炉火光交织' },
    { pid: 'career-01', text: '现代办公室，整面落地玻璃幕墙透入柔和天光' },
    { pid: 'career-02', text: '高层独立办公室，落地窗框入城市天际线' },
    { pid: 'career-03', text: '高挑天窗画室，北向自然光从上方柔和洒落' },
    { pid: 'career-04', text: '古老图书馆，深色木质书架从地面延伸至天花' },
    { pid: 'career-05', text: '电视台演播室，天花桁架柔光箱阵列提供均匀光' },
    { pid: 'career-06', text: '法庭，深色木质护墙板和高背法官椅' },
    { pid: 'career-07', text: '现代化手术室，无影灯均匀白光照明' },
    { pid: 'career-08', text: '精品咖啡馆吧台，意式咖啡机不锈钢机身折射暖光' },
    { pid: 'career-09', text: '工业风设计工作室，天窗光和裸露砖墙' },
    { pid: 'social-01', text: '酒吧吧台，霓虹灯管在墙面弯折成粉紫和橙红几何图形' },
    { pid: 'social-02', text: '高层屋顶露台，蓝调时刻城市天际线建筑剪影' },
    { pid: 'social-03', text: '花园草坪野餐，格纹野餐垫上藤编篮和法棍面包' },
    { pid: 'social-04', text: '高级餐厅夜景窗边，桌面烛光从下方形成暖光阵列' },
    { pid: 'social-05', text: '夜市街巷，灯泡串从摊位顶棚悬垂形成暖光阵列' },
    { pid: 'social-06', text: '独立书店阅读区，深色木质书架书脊色谱延伸至天花' },
    { pid: 'social-07', text: '户外音乐节，舞台桁架灯光矩阵投射彩色光束穿透暗场' },
    { pid: 'social-08', text: '日式户外温泉，桧木浴池和竹林围合' },
    { pid: 'social-09', text: '老城梧桐树荫街道，烘焙店橱窗暖黄灯光透出' },
  ];
  
  console.log(`Regenerating ${list.length} cover images with stored prompts...\n`);
  
  let ok = 0;
  for (let i = 0; i < list.length; i++) {
    const { pid, text } = list[i];
    const prompt = prompts[pid];
    if (!prompt) { console.log(`[${i + 1}/${list.length}] ${pid} NO PROMPT`); continue; }
    const success = await genOne(pid, text, prompt, i + 1, list.length);
    if (success) ok++;
    if (i < list.length - 1) await new Promise(r => setTimeout(r, 3000));
  }
  
  console.log(`\n=== DONE: ${ok}/${list.length} ===`);
}
main().catch(console.error);
