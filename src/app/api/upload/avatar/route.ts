import { NextRequest, NextResponse } from 'next/server';
import { validateAuth } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export async function POST(req: NextRequest) {
  const authError = validateAuth(req);
  if (authError) return authError;
  const rateError = rateLimit(req, 10, 60_000);
  if (rateError) return rateError;

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'NO_FILE', message: '未收到文件' }, { status: 400 });
    }

    if (file.type && !file.type.startsWith('image/')) {
      return NextResponse.json({ error: 'INVALID_FORMAT', message: '仅支持图片格式' }, { status: 400 });
    }

    const maxSize = 20 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json({ error: 'FILE_TOO_LARGE', message: '图片需≤20MB' }, { status: 400 });
    }

    // Save to public/avatars/ — returns a short path, not a data URL
    const ext = (file.type && file.type.split('/')[1]) || file.name?.split('.').pop() || 'jpg';
    const name = `avatar_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const dir = path.join(process.cwd(), 'public', 'avatars');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, name);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    const url = `/avatars/${name}`;
    return NextResponse.json({ url, subjectType: 'person', warning: null });
  } catch {
    return NextResponse.json({ error: 'UPLOAD_FAILED', message: '上传失败，请重试' }, { status: 500 });
  }
}
