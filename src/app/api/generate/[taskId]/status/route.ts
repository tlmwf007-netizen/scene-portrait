import { NextRequest, NextResponse } from 'next/server';
import { readTask } from '../../route';
import { getQueueLength } from '@/lib/jimeng';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const { taskId } = await params;
  const task = readTask(taskId);

  if (!task) {
    return NextResponse.json({ error: 'TASK_NOT_FOUND', message: '任务不存在' }, { status: 404 });
  }

  return NextResponse.json({
    status: task.status,
    resultUrl: task.resultUrl,
    progress: task.progress,
    message: task.message,
    estimatedSeconds: task.status === 'generating' ? Math.max(1, Math.round((100 - task.progress) / 5)) : 0,
    queuePosition: getQueueLength(),
  });
}
