import { NextRequest, NextResponse } from "next/server";
import { generatePrompt } from "@/lib/prompt-generator";
import { generateImage, getQueueLength } from "@/lib/jimeng";
import { detectCategory } from "@/lib/category-detector";
import type { SceneCategory } from "@/lib/category-detector";
import { resolveDisplayName } from "@/data/presetCases";
import { validateAuth, validateBetaKey } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { filterContent } from "@/lib/content-filter";
import { startCleanupScheduler } from "@/lib/cleanup";
import { logUsage } from "@/lib/usage-logger";
import fs from "fs";
import path from "path";
import sharp from "sharp";

// Start cleanup scheduler on first API call
let cleanupStarted = false;
function ensureCleanupStarted() {
  if (!cleanupStarted) {
    cleanupStarted = true;
    startCleanupScheduler();
  }
}

// File-based task store — survives HMR/server restart
interface TaskData {
  status:
    | "queued"
    | "prompting"
    | "generating"
    | "completed"
    | "failed"
    | "cancelled";
  resultUrl: string | null;
  progress: number;
  message: string;
  sceneText: string;
  promptText: string | null;
  createdAt: number;
  cancelled?: boolean;
}

const TASKS_DIR = path.join(process.cwd(), ".tasks");

function getTaskPath(taskId: string) {
  return path.join(TASKS_DIR, `${taskId}.json`);
}

function readTask(taskId: string): TaskData | null {
  try {
    const raw = fs.readFileSync(getTaskPath(taskId), "utf-8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
function writeTask(taskId: string, data: TaskData) {
  if (!fs.existsSync(TASKS_DIR)) fs.mkdirSync(TASKS_DIR, { recursive: true });
  fs.writeFileSync(getTaskPath(taskId), JSON.stringify(data));
}

export { readTask, writeTask };

export async function POST(req: NextRequest) {
  // Auth + rate limit
  ensureCleanupStarted();
  const betaError = validateBetaKey(req);
  if (betaError) return betaError;
  const authError = validateAuth(req);
  if (authError) return authError;
  const rateError = rateLimit(req, 30, 60_000);
  if (rateError) return rateError;

  try {
    const body = await req.json();
    const { sceneText, avatarUrl, ratio = "3:4", weddingStyle } = body;
    const preGenPrompt = body.promptText as string | undefined;

    if (!sceneText || typeof sceneText !== "string" || !sceneText.trim()) {
      return NextResponse.json(
        { error: "INVALID_SCENE", message: "请输入场景描述" },
        { status: 400 },
      );
    }

    const betaKey = req.headers.get("x-beta-key") || "unknown";

  const filterResult = filterContent(sceneText);
    if (!filterResult.allowed) {
      return NextResponse.json(
        { error: "CONTENT_BLOCKED", message: filterResult.reason || "内容不合规" },
        { status: 400 },
      );
    }

  // Limit concurrent generations
  const activeCount = (() => {
    if (!fs.existsSync(TASKS_DIR)) return 0;
    return fs.readdirSync(TASKS_DIR).filter((f) => {
      if (!f.endsWith('.json')) return false;
      try {
        const d = JSON.parse(fs.readFileSync(path.join(TASKS_DIR, f), 'utf-8'));
        return d.status === 'queued' || d.status === 'prompting' || d.status === 'generating';
      } catch { return false; }
    }).length;
  })();
  if (activeCount >= 3) {
    return NextResponse.json(
      { error: "TOO_MANY_TASKS", message: "当前有 3 张图片正在生成中，请等待完成后重试" },
      { status: 429 },
    );
  }

    const finalSceneText = weddingStyle
      ? `${sceneText}（${weddingStyle === "chinese" ? "中式" : "西式"}）`
      : sceneText;

    // Create task
    const taskId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    writeTask(taskId, {
      status: "queued",
      resultUrl: null,
      progress: 0,
      message: "排队中...",
      sceneText: finalSceneText,
      promptText: null,
      createdAt: Date.now(),
    });

    // Run pipeline in background
    runPipeline(taskId, finalSceneText, avatarUrl, ratio, preGenPrompt, betaKey).catch((err) => {
      console.error("[pipeline] fatal error:", err.message);
      const task = readTask(taskId);
      if (task) {
        task.status = "failed";
        task.message = err.message || "生成失败";
      }
    });

    return NextResponse.json({ taskId });
  } catch (err) {
    console.error("[generate] error:", err);
    return NextResponse.json(
      { error: "GENERATE_FAILED", message: "生成请求失败" },
      { status: 500 },
    );
  }
}

// Store AbortControllers for cancellation
const taskControllers = new Map<string, AbortController>();

export function cancelTask(taskId: string): boolean {
  const ctrl = taskControllers.get(taskId);
  if (ctrl) {
    ctrl.abort();
    taskControllers.delete(taskId);
    return true;
  }
  // Mark as cancelled in task file even if controller not found
  const task = readTask(taskId);
  if (task && task.status !== "completed" && task.status !== "failed") {
    writeTask(taskId, {
      ...task,
      status: "cancelled",
      cancelled: true,
      message: "已取消",
    });
  }
  return false;
}

function isCancelled(taskId: string): boolean {
  const task = readTask(taskId);
  return task?.cancelled === true;
}

async function runPipeline(
  taskId: string,
  sceneText: string,
  avatarUrl: string | null,
  ratio: string,
  preGenPrompt?: string,
  betaKey?: string,
) {
  const pipelineStart = Date.now();
  const controller = new AbortController();
  taskControllers.set(taskId, controller);

  const update = (partial: Partial<TaskData>) => {
    const task = readTask(taskId);
    if (task) writeTask(taskId, { ...task, ...partial });
  };

  let promptText = '';
  let category: SceneCategory = 'social';
  try {
    if (preGenPrompt && typeof preGenPrompt === "string" && preGenPrompt.trim()) {
      // Use pre-generated prompt (from preset case), skip DeepSeek
      promptText = preGenPrompt.trim();
      category = detectCategory(sceneText);
      update({ promptText, progress: 10 });
      console.log(`[pipeline:${taskId}] using pre-generated prompt (${promptText.length} chars)`);
    } else {
      // Stage 1: Generate prompt
      update({
        status: "prompting",
        progress: 3,
        message: "正在为您寻找合适机位",
      });
      const result = await generatePrompt(sceneText, controller.signal);
      promptText = result.prompt;
      category = result.category;
      if (isCancelled(taskId)) {
        update({ status: "cancelled", message: "已取消" });
        return;
      }
      console.log(
        `[pipeline:${taskId}] prompt generated (${promptText.length} chars):`,
        promptText.slice(0, 500),
      );
      update({ promptText });
    }

    // Stage 2: Generate image
    update({ status: "generating", progress: 10 });

    let refB64: string | null = null;
    let refUrl: string | null = null;
    if (avatarUrl) {
      if (avatarUrl.startsWith("data:")) {
        refB64 = avatarUrl.split(",")[1] || null;
      } else if (avatarUrl.startsWith("/avatars/")) {
        const filePath = path.join(process.cwd(), "public", avatarUrl);
        if (fs.existsSync(filePath)) {
          refB64 = fs.readFileSync(filePath).toString("base64");
        }
      } else {
        refUrl = avatarUrl;
      }
    }

    let switched = false;
    const result = await generateImage(
      promptText,
      refB64,
      refUrl,
      ratio,
      (progress) => {
        const pct = 10 + Math.round(progress * 0.85);
        if (!switched && progress >= 50) {
          switched = true;
          update({ progress: pct, message: "正在为您匹配合适动作" });
        } else {
          update({ progress: pct });
        }
      },
      controller.signal,
    );

    if (isCancelled(taskId)) {
      update({ status: "cancelled", message: "已取消" });
      return;
    }

    // Stage 3: Save result
    if (result.isPlaceholder) {
      update({ status: "failed", message: "生成失败，请重试" });
      return;
    }

    if (result.base64) {
      const resultsDir = path.join(process.cwd(), "public", "results");
      if (!fs.existsSync(resultsDir))
        fs.mkdirSync(resultsDir, { recursive: true });
      const fileName = `${taskId}.jpg`;
      let imageBuffer: Buffer = Buffer.from(result.base64, "base64");

      // Compress images for faster mobile loading
      try {
        const isTravel = category === "travel";

        // Step 1: resize — reserve 144px for bottom bar, final image ≈ 1200×1600 (3:4)
        imageBuffer = await sharp(imageBuffer)
          .resize({
            width: 1200,
            height: 1456,
            fit: "inside",
            withoutEnlargement: true,
          })
          .jpeg({ quality: 82, progressive: true })
          .toBuffer();

        // Step 2: add bottom white bar (all scenes)
        {
          const metadata = await sharp(imageBuffer).metadata();
          const w = metadata.width || 1200;
          const h = metadata.height || 1456;
          const barH = 144;

          let line1Text: string;
          let line2Text: string;
          if (isTravel) {
            // Resolve display name: preset → short name; free text → ask DeepSeek to extract
            const presetName = resolveDisplayName(sceneText);
            line1Text = presetName;
            let engName = "The Journey to Remember";
            try {
              const tRes = await fetch(
                "https://api.deepseek.com/v1/chat/completions",
                {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${process.env.ANTHROPIC_AUTH_TOKEN}`,
                  },
                  body: JSON.stringify({
                    model: "deepseek-chat",
                    max_tokens: 60,
                    temperature: 0,
                    messages: [
                      {
                        role: "user",
                        content: `Extract a short Chinese location name (≤10 chars) and a brief English name (≤25 chars) from this travel description. Return ONLY the two names separated by three pipe characters, nothing else. Example: 巴厘岛悬崖海滩|||Bali Cliff Beach\n\nDescription: ${sceneText}`,
                      },
                    ],
                  }),
                },
              );
              if (tRes.ok) {
                const tData = await tRes.json();
                const raw = tData?.choices?.[0]?.message?.content?.trim() || "";
                const parts = raw.split("|||");
                if (parts.length === 2) {
                  const cnName = parts[0].trim();
                  const enName = parts[1].trim();
                  // Guard against DeepSeek returning the template text verbatim
                  if (cnName && enName && cnName !== "中文名" && !cnName.includes("中文") && enName !== "English Name") {
                    if (presetName === sceneText.slice(0, 12)) {
                      line1Text = cnName.slice(0, 10);
                    }
                    engName = enName.slice(0, 28);
                  }
                }
                if (!engName || engName === "The Journey to Remember") {
                  engName = raw.replace(/\|\|\|.*/, "").slice(0, 28) || "The Journey to Remember";
                }
              }
            } catch {}
            line2Text = engName;
          } else {
            line1Text = "来EveryPic，随时出片";
            line2Text = "你在哪，世界就在哪";
          }

          // Extract ISO and focal length from prompt
          const isoMatch = promptText.match(/ISO\s*\d+/i);
          const isoText = isoMatch ? isoMatch[0].replace(/\s/g, " ") : "";
          const mmMatch = promptText.match(/(\d{2,3})mm/);
          const mmText = mmMatch ? mmMatch[0] : "";

          // 32px + 8px gap + 24px = 64px block, centered in 144px: top=(144-64)/2=40
          const line1Y = 56;
          const line2Y = 92;
          const svgText = isTravel
            ? `<svg width="${w}" height="${barH}" xmlns="http://www.w3.org/2000/svg">
              <rect width="${w}" height="${barH}" fill="white"/>
              <text x="54" y="${line1Y}" text-anchor="start" fill="#1d1d1f" font-size="32" font-family="-apple-system,PingFang SC,sans-serif" font-weight="600" dominant-baseline="central">${line1Text}</text>
              <text x="54" y="${line2Y}" text-anchor="start" fill="#86868b" font-size="24" font-family="-apple-system,PingFang SC,sans-serif" dominant-baseline="central">${line2Text}</text>
              <text x="${w - 54}" y="${line1Y}" text-anchor="end" fill="#1d1d1f" font-size="32" font-family="-apple-system,PingFang SC,sans-serif" font-weight="700" letter-spacing="0.04em" dominant-baseline="central">EveryPic</text>
              <text x="${w - 54}" y="${line2Y}" text-anchor="end" fill="#86868b" font-size="24" font-family="-apple-system,PingFang SC,sans-serif" dominant-baseline="central">你在哪，世界就在哪</text>
            </svg>`
            : `<svg width="${w}" height="${barH}" xmlns="http://www.w3.org/2000/svg">
              <rect width="${w}" height="${barH}" fill="white"/>
              <text x="54" y="${line1Y}" text-anchor="start" fill="#1d1d1f" font-size="32" font-family="-apple-system,PingFang SC,sans-serif" font-weight="600" dominant-baseline="central">${line1Text}</text>
              <text x="54" y="${line2Y}" text-anchor="start" fill="#86868b" font-size="24" font-family="-apple-system,PingFang SC,sans-serif" dominant-baseline="central">${line2Text}</text>
              <text x="${w - 54}" y="${line1Y}" text-anchor="end" fill="#1d1d1f" font-size="32" font-family="-apple-system,PingFang SC,sans-serif" font-weight="600" dominant-baseline="central">${isoText}</text>
              <text x="${w - 54}" y="${line2Y}" text-anchor="end" fill="#86868b" font-size="24" font-family="-apple-system,PingFang SC,sans-serif" dominant-baseline="central">${mmText}</text>
            </svg>`;

          imageBuffer = await sharp(imageBuffer)
            .extend({ bottom: barH, background: { r: 255, g: 255, b: 255 } })
            .composite([{ input: Buffer.from(svgText), top: h, left: 0 }])
            .jpeg({ quality: 82, progressive: true })
            .toBuffer();
          console.log(
            `[pipeline:${taskId}] compressed: ${Buffer.from(result.base64, "base64").length} → ${imageBuffer.length} bytes (bar added${isTravel ? ", travel" : ""})`,
          );
        }
      } catch (e) {
        console.warn(
          "[pipeline] compression failed, using original:",
          (e as Error).message,
        );
      }

      fs.writeFileSync(path.join(resultsDir, fileName), imageBuffer);
      const resultUrl = `/results/${fileName}`;

      update({
        status: "completed",
        progress: 100,
        resultUrl,
        message: "生成完成",
      });
      const t = readTask(taskId);
      const elapsed = t ? ((Date.now() - t.createdAt) / 1000).toFixed(1) : '?';
      console.log(`[pipeline:${taskId}] completed → ${resultUrl} (${elapsed}s, queue:${getQueueLength()})`);
      logUsage({ betaKey: betaKey || 'unknown', sceneText, promptLength: promptText.length, status: 'completed', resultUrl, elapsedMs: Date.now() - pipelineStart, timestamp: Date.now(), usedPreset: !!preGenPrompt });
    } else {
      update({ status: "failed", message: "生成失败：无图片返回" });
    }
  } catch (err) {
    if (isCancelled(taskId) || (err as Error).name === "AbortError") {
      update({ status: "cancelled", message: "已取消" });
      return;
    }
    console.error(`[pipeline:${taskId}] error:`, (err as Error).message);
    update({
      status: "failed",
      message: (err as Error).message || "生成失败",
    });
    logUsage({ betaKey: betaKey || 'unknown', sceneText, promptLength: promptText?.length || 0, status: 'failed', resultUrl: null, elapsedMs: Date.now() - pipelineStart, timestamp: Date.now(), usedPreset: !!preGenPrompt });
  } finally {
    taskControllers.delete(taskId);
  }
}
