import { NextRequest, NextResponse } from 'next/server';
import { readTask } from '../generate/route';
import fs from 'fs';
import path from 'path';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') || '1', 10);
  const pageSize = parseInt(searchParams.get('pageSize') || '20', 10);

  const completedWorks: { id: string; sceneText: string; resultUrl: string; ratio: string; createdAt: number }[] = [];
  const tasksDir = path.join(process.cwd(), '.tasks');

  try {
    const files = fs.readdirSync(tasksDir);
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const taskId = file.replace('.json', '');
      const task = readTask(taskId);
      if (task && task.status === 'completed' && task.resultUrl) {
        completedWorks.push({
          id: `work_${taskId}`,
          sceneText: task.sceneText || '',
          resultUrl: task.resultUrl,
          ratio: '3:4',
          createdAt: task.createdAt,
        });
      }
    }
  } catch {}

  completedWorks.sort((a, b) => b.createdAt - a.createdAt);
  const start = (page - 1) * pageSize;
  return NextResponse.json({ works: completedWorks.slice(start, start + pageSize), total: completedWorks.length });
}
