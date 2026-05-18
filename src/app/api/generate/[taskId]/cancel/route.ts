import { NextRequest, NextResponse } from 'next/server';
import { cancelTask, readTask } from '../../route';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const { taskId } = await params;
  const task = readTask(taskId);

  if (!task) {
    return NextResponse.json({ error: 'TASK_NOT_FOUND', message: '任务不存在' }, { status: 404 });
  }

  if (task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled') {
    return NextResponse.json({ message: '任务已结束' });
  }

  cancelTask(taskId);
  return NextResponse.json({ message: '已取消' });
}
