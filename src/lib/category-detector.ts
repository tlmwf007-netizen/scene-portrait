export type SceneCategory = 'travel' | 'social' | 'career' | 'ceremony';

const CATEGORY_RULES: Array<{ category: SceneCategory; keywords: RegExp[] }> = [
  {
    category: 'ceremony',
    keywords: [
      /婚礼/, /结婚/, /wedding/, /宴会厅/, /彩窗/, /花拱/,
      /毕业/, /学位/, /颁奖/, /剪彩/, /生日/, /满月/, /百日/,
      /节日/, /圣诞/, /春节/, /除夕/, /年夜饭/, /元宵/, /灯会/, /求婚/,
      /订婚/, /戒指/, /纪念日/, /成人礼/, /洗礼/, /退休/,
      /红灯笼/, /囍/, /龙凤/, /中式婚/, /喜庆/,
    ],
  },
  {
    category: 'career',
    keywords: [
      /办公/, /会议/, /实验室/, /研发/, /工作/, /创意空间/,
      /教室/, /讲台/, /演播/, /录音/, /手术/, /厨房/, /后厨/,
      /法庭/, /律所/, /画室/, /工作室/, /买手店/, /工地/, /施工/,
      /咖啡师/, /咖啡机/, /吧台工作/, /调酒师/, /图书馆/, /书房/, /黑板/, /板书/,
      /医生/, /兽医/, /美容/, /grooming/,
    ],
  },
  {
    category: 'social',
    keywords: [
      /咖啡厅/, /聚会/, /晚餐/, /酒会/, /酒吧/, /夜店/, /野餐/,
      /派对/, /露台/, /屋顶/, /画廊/, /展览/, /早午餐/, /brunch/,
      /音乐节/, /演唱会/, /livehouse/, /市集/, /夜市/,
      /书店/, /阅读/, /健身/, /瑜伽/, /KTV/, /包厢/,
      /电影/, /游艇/, /帆船/, /温泉/, /散步/, /citywalk/,
      /逛街/, /下午茶/, /甜品/, /餐厅/, /烘焙店/, /橱窗/,
      /街道/, /梧桐/, /烛光晚餐/, /夜景窗边/,
    ],
  },
  {
    category: 'travel',
    keywords: [
      /旅行/, /旅游/, /地标/, /铁塔/, /摩天/, /山巅/, /灯塔/,
      /教堂/, /宫殿/, /城门/, /博物馆/, /天际线/, /远景/,
      /峡谷/, /悬崖/, /海滩/, /海岸/, /湖泊/, /码头/,
      /花海/, /草原/, /森林/, /竹林/, /林荫/, /沙漠/, /戈壁/,
      /雪/, /冰川/, /古镇/, /寺庙/, /神社/, /废墟/, /遗迹/,
      /街拍/, /桥梁/, /大桥/, /运河/, /游乐/, /迪士尼/, /摩天轮/, /夜景/,
      /极光/, /乡村/, /田园/, /瀑布/, /溪流/, /出海/, /海岛/,
      /咖啡馆/, /叹息桥/, /左岸/,
    ],
  },
];

export function detectCategory(sceneText: string): SceneCategory {
  for (const rule of CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      if (kw.test(sceneText)) return rule.category;
    }
  }
  // Default: if contains outdoor/nature elements → travel, otherwise → social
  if (/山|海|天|云|日|花|树|街|路|城|建筑|景|河|桥|岛|湾|湖|岸|峰|谷|寺|塔|宫|园/.test(sceneText)) return 'travel';
  return 'social';
}
