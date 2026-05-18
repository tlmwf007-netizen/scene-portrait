import crypto from 'crypto';
import https from 'https';

const AK = process.env.JIMENG_AK || '';
const SK = process.env.JIMENG_SK || '';
const API_HOST = 'visual.volcengineapi.com';
const REGION = 'cn-north-1';
const SERVICE = 'cv';
const VERSION = '2022-08-31';
const REQ_KEY = process.env.JIMENG_REQ_KEY || 'jimeng_t2i_v40';

interface RatioConfig {
  size?: number;
  width?: number;
  height?: number;
}

const RATIOS: Record<string, RatioConfig> = {
  '1:1': { size: 4194304 },
  '3:4': { width: 1773, height: 2364 },
  '4:3': { width: 2364, height: 1773 },
  '9:16': { width: 1536, height: 2730 },
  '16:9': { width: 2730, height: 1536 },
};

// ── Concurrency control ──
// 即梦 API only allows 1 in-flight generation task per account.
// Serialize the entire submit+poll+retry cycle while allowing
// prompt generation and image upload to happen in parallel.
let genQueue: Promise<void> = Promise.resolve();
let queueLength = 0;

function enqueueGeneration<T>(fn: () => Promise<T>): Promise<T> {
  queueLength++;
  return new Promise<T>((resolve, reject) => {
    genQueue = genQueue.then(async () => {
      queueLength--;
      try {
        resolve(await fn());
      } catch (e) {
        reject(e);
      }
    });
  });
}

/** Returns the current queue length (0 = idle, 1+ = waiting). */
export function getQueueLength(): number {
  return queueLength;
}

let lastSubmitTime = 0;
const MIN_SUBMIT_GAP_MS = 800;

async function rateLimitSubmit<T>(fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const wait = Math.max(0, MIN_SUBMIT_GAP_MS - (now - lastSubmitTime));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastSubmitTime = Date.now();
  return fn();
}

// Cache reference image uploads to avoid re-uploading the same avatar
const uploadCache = new Map<string, string>();

// ── Signing ──
function sha256Hex(d: string): string {
  return crypto.createHash('sha256').update(d).digest('hex');
}
function hmacSha256(k: string | Buffer, d: string): Buffer {
  return crypto.createHmac('sha256', k).update(d).digest();
}
function hmacSha256Hex(k: string | Buffer, d: string): string {
  return crypto.createHmac('sha256', k).update(d).digest('hex');
}

function sign(host: string, query: string, headers: Record<string, string>, body: string, dateISO: string): string {
  const short = dateISO.slice(0, 8);
  const signedHeaders = ['host', 'x-content-sha256', 'x-date'];
  const ss = signedHeaders.join(';');
  const canonicalHeaders = signedHeaders
    .map((k) => {
      const key = Object.keys(headers).find((rk) => rk.toLowerCase() === k)!;
      return `${k}:${headers[key]}`;
    })
    .join('\n');
  const cr = ['POST', '/', query, canonicalHeaders + '\n', ss, sha256Hex(body)].join('\n');
  const sts = [
    'HMAC-SHA256',
    dateISO,
    `${short}/${REGION}/${SERVICE}/request`,
    sha256Hex(cr),
  ].join('\n');
  const kd = hmacSha256(SK, short);
  const kr = hmacSha256(kd, REGION);
  const ks = hmacSha256(kr, SERVICE);
  const kSign = hmacSha256(ks, 'request');
  return `HMAC-SHA256 Credential=${AK}/${short}/${REGION}/${SERVICE}/request, SignedHeaders=${ss}, Signature=${hmacSha256Hex(kSign, sts)}`;
}

function apiReq(action: string, bodyObj: Record<string, unknown>): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(bodyObj);
    const query = `Action=${action}&Version=${VERSION}`;
    const now = new Date();
    const dateISO = now.toISOString().replace(/[:-]/g, '').replace(/\.\d{3}Z/, '') + 'Z';
    const bh = sha256Hex(body);
    const headers: Record<string, string> = {
      Host: API_HOST,
      'Content-Type': 'application/json',
      'X-Date': dateISO,
      'X-Content-Sha256': bh,
    };
    headers['Authorization'] = sign(API_HOST, query, headers, body, dateISO);

    const req = https.request(
      {
        hostname: API_HOST,
        path: '/?' + query,
        method: 'POST',
        headers,
        timeout: 30000,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(new Error('parse: ' + data.slice(0, 200)));
          }
        });
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function submitTask(prompt: string, refUrl: string | null, ratio: string): Promise<string> {
  const rc = RATIOS[ratio] || RATIOS['1:1'];
  const reqBody: Record<string, unknown> = {
    req_key: REQ_KEY,
    prompt: prompt.slice(0, 800),
    scale: 50,
    force_single: true,
    ...rc,
  };
  if (refUrl) {
    reqBody.image_urls = [refUrl];
  }

  const res = await apiReq('CVSync2AsyncSubmitTask', reqBody);
  if (res.ResponseMetadata && (res.ResponseMetadata as Record<string, unknown>).Error) {
    throw new Error(((res.ResponseMetadata as Record<string, unknown>).Error as Record<string, string>).Message || 'submit failed');
  }
  if (res.code && res.code !== 10000) {
    throw new Error((res.message as string) || 'submit failed');
  }
  const taskId = (res.data as Record<string, string>)?.task_id || (res.Result as Record<string, string>)?.task_id;
  if (!taskId) throw new Error('no task id returned');
  return taskId;
}

async function getResult(taskId: string): Promise<Record<string, unknown> | null> {
  const res = await apiReq('CVSync2AsyncGetResult', { req_key: REQ_KEY, task_id: taskId });
  if (res.ResponseMetadata && (res.ResponseMetadata as Record<string, unknown>).Error) {
    throw new Error(((res.ResponseMetadata as Record<string, unknown>).Error as Record<string, string>).Message || 'query failed');
  }
  if (res.code && res.code !== 10000 && res.data === null) {
    throw new Error((res.message as string) || 'query failed');
  }
  return (res.data || res.Result) as Record<string, unknown> | null;
}

async function uploadImageToHost(base64: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = Buffer.from(base64, 'base64');
    // Detect actual image type from header bytes
    let ext = 'jpg'; let mime = 'image/jpeg';
    if (img[0] === 0x89 && img[1] === 0x50) { ext = 'png'; mime = 'image/png'; }
    else if (img[0] === 0x52 && img[1] === 0x49) { ext = 'webp'; mime = 'image/webp'; }
    const boundary = '----FB' + Math.random().toString(36).slice(2);
    const hdr = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="source"; filename="r.${ext}"\r\nContent-Type: ${mime}\r\n\r\n`
    );
    const ftr = Buffer.from(
      `\r\n--${boundary}\r\nContent-Disposition: form-data; name="key"\r\n\r\n6d207e02198a847aa98d0a2a901485a5\r\n--${boundary}\r\nContent-Disposition: form-data; name="format"\r\n\r\njson\r\n--${boundary}--\r\n`
    );
    const body = Buffer.concat([hdr, img, ftr]);

    const req = https.request(
      {
        hostname: 'freeimage.host',
        path: '/api/1/upload',
        method: 'POST',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': body.length,
        },
        timeout: 30000,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            const j = JSON.parse(data);
            if (j.status_code === 200 && j.image?.url) {
              resolve(j.image.url);
            } else {
              reject(new Error('upload: ' + (j.status_txt || 'fail')));
            }
          } catch {
            reject(new Error('upload parse error'));
          }
        });
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function fetchImageAsBase64(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('base64')));
    }).on('error', reject);
  });
}

/**
 * Generate an image using 即梦 4.6 API.
 * @param prompt - The photography prompt (generated by the scene-portrait skill)
 * @param refB64 - Base64-encoded reference image (optional)
 * @param refUrl - Pre-hosted reference image URL (optional, takes priority over refB64)
 * @param ratio - Aspect ratio (default: '3:4')
 * @param onProgress - Optional progress callback
 * @returns Base64-encoded result image
 */
export async function generateImage(
  prompt: string,
  refB64: string | null,
  refUrl: string | null,
  ratio: string = '3:4',
  onProgress?: (progress: number) => void,
  signal?: AbortSignal
): Promise<{ base64: string; isPlaceholder: boolean }> {
  // Determine reference URL (with cache to avoid duplicate uploads)
  let url = refUrl || null;
  if (!url && refB64) {
    const cacheKey = refB64.slice(0, 100);
    const cached = uploadCache.get(cacheKey);
    if (cached) {
      url = cached;
      console.log('[jimeng] using cached ref url:', url);
    } else {
      try {
        console.log('[jimeng] uploading reference image...');
        url = await uploadImageToHost(refB64);
        uploadCache.set(cacheKey, url);
        console.log('[jimeng] ref url:', url);
      } catch (e) {
        console.warn('[jimeng] upload failed, generating without reference:', (e as Error).message);
        url = null;
      }
    }
  }

  console.log('[jimeng] submitting task with prompt:', prompt.slice(0, 80) + '...');

  // Serialize the 即梦 generation phase — API only allows 1 concurrent task
  return enqueueGeneration(async () => {
    try {
      const taskId = await rateLimitSubmit(() => submitTask(prompt, url, ratio));
      console.log('[jimeng] task:', taskId);
      onProgress?.(5);

      for (let i = 0; i < 60; i++) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        await new Promise((r) => setTimeout(r, 2000));
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const r = await getResult(taskId);
        if (!r) {
          onProgress?.(5 + i * 1.5);
          continue;
        }

        const st = (r.status || r.code || -1) as string | number;
        console.log(`[jimeng] poll ${i + 1}: status=${st}`);

        if (typeof st === 'number' && st >= 50000) {
          throw new Error('img fail: ' + ((r.message as string) || 'err ' + st));
        }
        if (st === 'failed' || st === 3) {
          throw new Error('img fail: ' + ((r.fail_reason as string) || (r.message as string) || ''));
        }
        if (st === 'done' || st === 2 || st === 0 || st === 10000) {
          console.log('[jimeng] generation complete');
          onProgress?.(100);

          const d = (r.data || r) as Record<string, unknown>;
          const binaryData = d.binary_data_base64 as string[] | undefined;
          if (binaryData?.[0]?.length) {
            return { base64: binaryData[0], isPlaceholder: false };
          }

          const urls = (d.image_urls || (r as Record<string, unknown>).image_urls) as string[] | undefined;
          if (urls?.[0]) {
            const b64 = await fetchImageAsBase64(urls[0]);
            return { base64: b64, isPlaceholder: false };
          }

          throw new Error('no image in response');
        }

        onProgress?.(5 + Math.min(i * 1.5, 85));
      }

      throw new Error('timeout 120s');
    } catch (err) {
      console.error('[jimeng] attempt 1 failed:', (err as Error).message);
      // Wait then retry once
      await new Promise((r) => setTimeout(r, 5000));
      try {
        console.log('[jimeng] retrying...');
        const taskId2 = await rateLimitSubmit(() => submitTask(prompt, url, ratio));
        console.log('[jimeng] retry task:', taskId2);
        onProgress?.(5);
        for (let i = 0; i < 40; i++) {
          if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
          await new Promise((r) => setTimeout(r, 2000));
          if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
          const r = await getResult(taskId2);
          if (!r) continue;
          const st = (r.status || r.code || -1) as string | number;
          if (typeof st === 'number' && st >= 50000) throw new Error('img fail: ' + ((r.message as string) || 'err ' + st));
          if (st === 'failed' || st === 3) throw new Error('img fail');
          if (st === 'done' || st === 2 || st === 0 || st === 10000) {
            const d = (r.data || r) as Record<string, unknown>;
            const bin = d.binary_data_base64 as string[] | undefined;
            if (bin?.[0]) return { base64: bin[0], isPlaceholder: false };
            const urls = (d.image_urls || (r as Record<string, unknown>).image_urls) as string[] | undefined;
            if (urls?.[0]) { const b64 = await fetchImageAsBase64(urls[0]); return { base64: b64, isPlaceholder: false }; }
          }
          onProgress?.(5 + Math.min(i * 1.5, 85));
        }
      } catch (retryErr) {
        console.error('[jimeng] retry also failed:', (retryErr as Error).message);
      }
      return { base64: createPlaceholderImage(prompt), isPlaceholder: true };
    }
  });
}

function createPlaceholderImage(prompt: string): string {
  const colors = ['#e8d5c4', '#d4c5c4', '#c4c8d5', '#d5c4d0', '#c4d5cc'];
  const hash = prompt.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const bg = colors[hash % colors.length];
  const snippet = prompt.slice(0, 50);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1067" viewBox="0 0 800 1067">
    <rect width="800" height="1067" fill="${bg}"/><text x="400" y="500" text-anchor="middle" fill="white" font-size="36" font-family="system-ui,sans-serif" font-weight="600">AI 出片中...</text><text x="400" y="550" text-anchor="middle" fill="rgba(255,255,255,0.6)" font-size="18" font-family="system-ui,sans-serif">${snippet}</text><text x="400" y="590" text-anchor="middle" fill="rgba(255,255,255,0.35)" font-size="14" font-family="system-ui,sans-serif">请重试或更换场景</text></svg>`;
  return Buffer.from(svg).toString('base64');
}
