import fs from 'fs';
import path from 'path';
import { detectCategory } from './category-detector';
import type { SceneCategory } from './category-detector';

const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';
const DEEPSEEK_MODEL = 'deepseek-chat';

// ── Load skill & reference content at module init ──
const SKILL_DIR = path.join(process.cwd(), '..', '.claude', 'skills', 'scene-portrait');
const REF_DIR = path.join(SKILL_DIR, 'references');

let skillCore = '';
const refCache: Record<string, string> = {};

function loadFile(filePath: string): string {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    console.warn(`[prompt-gen] could not read: ${filePath}`);
    return '';
  }
}

function initSkillContent() {
  if (skillCore) return; // already loaded

  // Load SKILL.md (strip YAML frontmatter)
  const skillRaw = loadFile(path.join(SKILL_DIR, 'SKILL.md'));
  skillCore = skillRaw.replace(/^---[\s\S]*?---\n?/, '').trim();

  // Load all 4 reference files
  for (const cat of ['travel', 'social', 'career', 'ceremony']) {
    const nameMap: Record<string, string> = {
      travel: 'travel-scenes.md',
      social: 'social-scenes.md',
      career: 'career-scenes.md',
      ceremony: 'ceremony-scenes.md',
    };
    refCache[cat] = loadFile(path.join(REF_DIR, nameMap[cat]));
  }

  console.log('[prompt-gen] skill content loaded:',
    `core=${skillCore.length}chars`,
    Object.entries(refCache).map(([k, v]) => `${k}=${v.length}chars`).join(', ')
  );
}

function buildSystemPrompt(category: SceneCategory): string {
  initSkillContent();

  const refContent = refCache[category] || '';

  return `${skillCore}

---

## 当前场景类型参考（${category}）

以下为该场景类型的详细摄影参数、空间特征、光线策略、关键视觉元素和环境氛围：

${refContent}

---

## ⚠️ 关键提醒
- 用户输入的每一个具体场景元素（地点、物体、建筑等）必须成为画面核心锚点——描写其形貌、材质、空间位置
- 场景必须丰富具体：环境中有哪些物体、什么材质、如何排列、光线在物体间如何反射。杜绝空旷简陋的场景描述
- 根据上述参考文件中匹配度最高的子场景，提取其空间特征、光线策略、关键视觉元素来构建提示词
- 摄影参数（焦段/光圈/ISO/色温）从参考文件的参数表中精确选取，不得随意编造
- 出片风格统一为当代高画质审美——干净的色彩、细腻的肤质、适中的微反差。杜绝糖水片、影楼风、廉价HDR

---

## 🔴 人物与场景融合（最高优先级，不可遗漏）

提示词中必须用大量篇幅（至少占总字数40%）描写人物与场景的物理融合。以下五项全部覆盖，每一项都要写2-3句具体细节：

### 1. 接触面
人物与支撑面的接触——如"人物稳立于青石板路面，鞋底与石板的接触处有微弱阴影——来自于侧上方建筑间隙洒入的日光""人物坐于皮质卡座上，身体重心在座面形成的自然凹陷"——不指定身体部位（脚/手/鞋/足留给参考图决定），只写接触面的物理反应（压痕、阴影方向、接触面的材质纹理在受压处的细微变化）

### 2. 皮肤光反射
场景环境光在人物皮肤表面的自然表现——如"上方水晶吊灯的暖白漫射光（约3200K）在人物额头和鼻梁形成微弱的高光过渡面""侧面窗光约5500K在人物面向窗的一侧面颊形成柔和的冷调亮面，背向窗的一侧则被室内暖黄壁灯（约2800K）的漫反射温柔填充""深色墙面的微弱漫反射在阴影侧形成极轻微的冷调补光"——光线的影响是场景光场的被动结果，不是刻意打光

### 3. 环境力
场景中的气流对人物头发的影响——如"海风自右向左使人物发丝向左侧飘动，与远处棕榈叶的摆动方向一致""室内空调微气流使人物鬓角发丝有极轻微浮动""林间微风吹过使人物额前碎发轻微扬起，与树叶的沙沙声同步"——必须与场景中可见的环境元素（树叶、旗帜、窗帘等）的运动方向一致

### 4. 眼神光
人物眼神光中必须精确映出场景光源的形态——如"人物眼神光中映出左侧大面积窗光的矩形亮点""近处烛光在人物眼中形成两枚细小的暖橙色高光点""上方水晶吊灯的若干暖白高光点在人物眼中呈弧形排列""远处霓虹灯管在人物眼中映出模糊的粉紫色光斑"——光源的数量、位置、形状、颜色必须与实际场景光源布局吻合

### 5. 物理互动
人物与场景中可交互物体的接触——如"一手轻搭木质桌面边缘——指尖与深色木纹的接触处可见轻微的皮肤受压""立于石栏旁，一手自然扶在粗糙石灰岩表面——手掌与石材纹理的轻微接触压力""翻阅书页——指尖与纸面的接触细节"——接触的物体由场景自然推断，不强造互动。但当用户输入中明确提到具体物体（如"咖啡杯""书本""栏杆"），该物体必须出现在此项中

---

**输出前强制检查：上述五项融合细节是否全部覆盖？每一项是否写了2-3句？融合描述是否占总字数的40%以上？如果否，必须补充。**`;
}

export async function generatePrompt(
  sceneText: string,
  signal?: AbortSignal
): Promise<{
  prompt: string;
  category: SceneCategory;
}> {
  const category = detectCategory(sceneText);
  const systemPrompt = buildSystemPrompt(category);

  console.log(`[prompt-gen] system prompt size: ${systemPrompt.length} chars (core=${skillCore.length}, ref=${refCache[category]?.length || 0})`);

  const apiKey = process.env.ANTHROPIC_AUTH_TOKEN;
  if (!apiKey) {
    throw new Error('ANTHROPIC_AUTH_TOKEN not set');
  }

  // Combine external signal with internal 30s timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  if (signal) {
    signal.addEventListener('abort', () => controller.abort());
  }

  try {
    const response = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        max_tokens: 3072,
        temperature: 0.7,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `请为以下场景生成专业人像摄影提示词：\n\n用户场景描述：${sceneText}\n\n强制要求：\n1. 人物全身从头顶到脚底完整呈现，不可裁切；构图多样性通过焦段和距离实现（环境肖像/均衡肖像/紧凑肖像）\n2. 从「拍摄手法参考」表中选取匹配场景情绪的1-2种拍摄手法，不套用单一模板\n3. ⚠️ 人物姿势由场景自然决定，严禁套用固定模板。禁止使用\"如被同伴唤住转身回眸\"\"停步回望\"\"微侧身体\"等千篇一律的描述。姿势必须与场景的具体物理空间和活动逻辑绑定：有座位的场景→自然坐下、倚靠栏杆→肘部轻搁、登山徒步→真实行走动态、海滩→赤足踩沙或踏浪、极光/星空→仰望天空的颈部角度、市场/街道→浏览橱窗或摊位的自然状态。同一条约束中必须包含：①面部朝向（正面/半侧/侧脸/仰头/低头）由场景光源方向和视觉焦点决定 ②手臂位置和手部动作必须来自场景中真实存在的物体（石栏、门框、植物、台阶等），严禁凭空编造 ③人物的整体姿态线（S形/垂直线/对角线/三角形）由场景空间结构决定。高能量场景（丛林/沙漠/暴风/火山/极地）→探险纪实的张力姿态（拨藤蔓/攀爬/跨倒木/逆风前行/双手支撑/大幅度跨步）；低能量场景（咖啡厅/书店/古镇/教堂/高山草甸）→自然松弛但不雷同——每次生成时随机选择坐/立/倚/行四种状态之一，同一状态每次选择不同的场景交互物。身体和脸同时正对镜头是可以的，但必须通过重心偏移、肩线微斜、手臂自然动作来避免证件照式的僵硬对称。禁止双脚平齐双臂垂侧的僵硬站姿。禁止日式鞠躬等特定文化仪式动作\n4. ⚠️ 拍摄机位高度由场景空间特征决定，严禁一律平视。悬崖/天台/山顶/高楼→俯拍（相机高于人物眼平线，向下倾斜，将远景深度纳入画面）。草原/海滩/街道→平视偏上微俯（相机略高于眼平线10-30cm，兼顾地面纹理与远景）。低矮室内/地下室/洞穴→微仰拍（相机略低于眼平线，增强空间包容感）。极光/星空/巨树/高建筑→仰拍（相机低于人物肩部，向上倾斜，突出主体的宏大感）。提示词中必须明确写出相机相对于人物眼平线的高度和倾斜方向\n5. ⚠️ 旅行场景地理真实性强制约束（最高优先级）：所有建筑、地貌、植被、气候元素必须是该真实地点确实存在的，禁止凭空编造。提示词中描述物体颜色和材质时，必须考虑图像生成模型可能产生的误解——例如金字塔上部不要写\"白色石灰岩饰面\"（会被模型误读为积雪），应写\"风化后的暖米黄色石灰岩\"。特别禁止以下常见模型幻觉：埃及/沙漠/热带场景出现冰雪积雪；热带海滩出现雪山；温带城市出现棕榈树。不确定的地理细节宁可不写。所有环境物体必须明确与人物身高的尺度比例——树是多高（须仰视还是与人等高的灌木）、建筑门窗与人的大小对比、山峰的真实海拔感，禁止人不树等大等比例失调\n6. 根据参考文件中匹配度最高的子场景，提取其空间特征、光线策略、关键视觉元素来构建提示词\n7. ⚠️ 必须用至少40%的篇幅详细描写五类融合细节（接触面、皮肤光反射、环境力对头发的影响、眼神光中的光源形态、人物与场景物体的物理互动）——这是本提示词最重要的质量指标\n9. 提升出片高级感——杜绝糖水片、影楼风、廉价HDR、网红滤镜感，色彩克制、光影自然\n10. ⚠️ 文化元素克制原则（最高优先级）：严禁堆砌刻板文化符号。中式场景：禁止漫天红灯笼矩阵、禁止满屏龙凤红绸——改用2-3个精选元素（如一对红烛、一幅书法、一件青花瓷）含蓄暗示文化身份。西式场景：禁止滥用玫瑰花瓣雨、水晶吊灯矩阵。日式场景：禁止滥用千本鸟居。场景的文化标识应通过建筑结构、自然材质、光色温度来传达，而非廉价的符号轰炸。每个文化元素必须有其在场景中存在的物理理由，而非仅为装饰悬挂\n11. 直接输出提示词文本`,
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const err = await response.text().catch(() => 'unknown');
      throw new Error(`DeepSeek API error ${response.status}: ${err.slice(0, 300)}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content || typeof content !== 'string') {
      console.error('[prompt-gen] unexpected response:', JSON.stringify(data).slice(0, 300));
      throw new Error('Empty response from DeepSeek');
    }

    return { prompt: content.trim(), category };
  } finally {
    clearTimeout(timeoutId);
  }
}
