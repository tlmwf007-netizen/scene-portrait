# 随片 EveryPic — AI 人像写真 Web App

## 技术栈

- Next.js 16.2 (Turbopack) + App Router
- Zustand 状态管理 + framer-motion 动画
- DeepSeek API 生成摄影提示词
- 即梦 API（`jimeng_t2i_v40` / Seedream 4.0）生成图片
- sharp 服务端图片压缩与合成

## 项目结构

```
web/
├── src/
│   ├── app/
│   │   ├── api/generate/           # 主生成接口 POST
│   │   │   ├── route.ts            # 核心 pipeline：prompt生成 → 图片生成 → 压缩+白条
│   │   │   └── [taskId]/
│   │   │       ├── cancel/route.ts # 取消任务
│   │   │       └── status/route.ts # 查询任务状态
│   │   ├── api/upload/avatar/      # 形象照上传
│   │   ├── layout.tsx              # 根布局
│   │   └── page.tsx                # 首页
│   ├── components/
│   │   ├── HeroSection.tsx         # 顶部标题+输入框
│   │   ├── InputBar.tsx            # 场景输入栏+快捷标签
│   │   ├── GallerySection.tsx      # 案例/作品网格
│   │   ├── SceneCard.tsx           # 案例卡片
│   │   ├── TabBar.tsx              # 分类标签栏（我的出片/全部/旅行/仪式/职业/社交）
│   │   ├── TopNav.tsx              # 桌面端顶部导航
│   │   ├── MyDrawer.tsx            # 右侧"我的出片"抽屉
│   │   ├── AvatarPanel.tsx         # "我的形象"侧边栏
│   │   ├── PreviewModal.tsx        # 图片大图预览（含"去出片"/"再拍一次"）
│   │   └── MobileAvatarFab.tsx     # 手机端悬浮头像按钮
│   ├── data/
│   │   └── presetCases.ts          # 36个预设案例（含预存 promptText）
│   ├── lib/
│   │   ├── jimeng.ts               # 即梦 API 封装（签名、提交、轮询、队列）
│   │   ├── prompt-generator.ts     # DeepSeek 提示词生成
│   │   ├── category-detector.ts    # 场景分类器
│   │   ├── api.ts                  # 前端 API 客户端
│   │   ├── storage.ts              # localStorage 封装
│   │   └── constants.ts            # 常量（TAB_ORDER, TAB_LABELS 等）
│   ├── store/
│   │   └── useAppStore.ts          # Zustand 全局状态
│   └── types/
│       └── index.ts                # TypeScript 类型定义
├── public/
│   ├── presets/                    # 36张案例封面图
│   └── results/                    # 用户生成的结果图
├── scripts/
│   ├── gen-presets.mjs             # 批量生成案例封面
│   ├── gen-prompts.mjs             # 批量生成案例提示词
│   ├── regen-prompts.mjs           # 重新生成指定案例提示词
│   ├── regen-covers.mjs            # 重新生成指定案例封面
│   └── preset-prompts.json         # 预存提示词 JSON
└── .tasks/                         # 任务状态文件（基于文件系统，重启不丢）
```

## 核心流程

### 用户生成图片
1. 用户上传形象照 → `/api/upload/avatar` → 保存到 `public/avatars/`
2. 用户输入场景文案（或选择预设案例）→ 点击"去出片"
3. 前端调用 `requestGenerate()` → 后端 `/api/generate`
4. 后端 pipeline：
   - 如果是预设案例，使用预存的 `promptText` 跳过 DeepSeek
   - 否则调用 DeepSeek 生成摄影提示词（~30s）
   - 即梦 API 生成图片（~30-60s，**串行队列**，一次只跑一个）
   - sharp 压缩 + 叠加白色底栏（旅行场景显示地点名，其他显示"来EveryPic，随时出片"）
5. 前端轮询 `/api/generate/[taskId]/status` → 完成后加入"我的出片"

### 预设案例
- 36个案例，分布：旅行9 / 仪式9 / 职业9 / 社交9
- 每个案例包含：`sceneName`（短名）、`sceneText`（完整描述）、`promptText`（预生成提示词）、`coverUrl`（封面图）
- 点击预设案例→大图预览→"去出片"直接用预存 prompt，快 15-20s
- 封面图与预存 prompt 保持同步（用同一份 prompt 生成）

## 关键配置

- **即梦 API**：`jimeng.ts` 中的 `AK`、`SK`、`REQ_KEY`
- **DeepSeek API**：环境变量 `ANTHROPIC_AUTH_TOKEN`
- **并发生成**：即梦 API 只允许 1 个并发任务，`jimeng.ts` 中 `enqueueGeneration` 负责串行化
- **提示词约束**：`prompt-generator.ts` 中的 user message 控制生成风格

## 安全措施

- **API 鉴权**：`/api/generate`、`/api/upload/avatar` 等端点需要 `Authorization: Bearer <token>`，token 通过 `API_AUTH_TOKEN` 配置
- **频率限制**：生图接口 30次/分钟/IP，上传接口 10次/分钟/IP，通过 `lib/rate-limit.ts` 实现（内存 Map）
- **内容过滤**：`lib/content-filter.ts` 拦截 NSFW/暴力/政治敏感词汇
- **密钥管理**：AK/SK/Token 全部走环境变量，`.env.example` 记录模板，`.env.local` 存实际值（已 gitignore）
- **自动清理**：`.tasks/` 和 `public/results/` 中的过期文件（>24h）每小时清理一次
- **用户会话隔离**：`lib/session.ts` 为每个浏览器生成唯一 sessionId，localStorage 持久化
- **健康检查**：`GET /api/health` 返回服务状态和 up time
- **成本追踪**：生图 pipeline 日志记录耗时和队列位置，便于监控 API 用量
- **批量清除**：抽屉"我的出片"支持一键清除全部已完成作品

## 运维端点

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/health` | GET | 健康检查 |
| `/api/generate` | POST | 生图（需鉴权） |
| `/api/upload/avatar` | POST | 上传形象照（需鉴权） |

## 环境变量

| 变量 | 用途 | 必需 |
|------|------|------|
| `JIMENG_AK` | 即梦 Access Key | 是 |
| `JIMENG_SK` | 即梦 Secret Key | 是 |
| `JIMENG_REQ_KEY` | 即梦模型 key（默认 `jimeng_t2i_v40`） | 否 |
| `ANTHROPIC_AUTH_TOKEN` | DeepSeek API Key | 是 |
| `API_AUTH_TOKEN` | API 鉴权令牌 | 是 |
| `NEXT_PUBLIC_API_AUTH_TOKEN` | 前端使用的鉴权令牌（需与 API_AUTH_TOKEN 一致） | 是 |

## 注意事项

- 任务状态存在 `.tasks/` 目录，JSON 文件，dev server 重启不丢失
- 类别检测顺序：ceremony → career → social → travel，请确保关键词不冲突
- 封面图文件名必须与 pid 对应（如 `travel-06.jpg`），`coverUrl` 同理
- 即梦 CLI（`dreamina`）需要 Maestro VIP，当前不可用，仍使用 API 方案
- `/api/generate/[taskId]/cancel` 和 `/api/generate/[taskId]/status` 无鉴权保护（方便轮询），如有安全需求可加上
