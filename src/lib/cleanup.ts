import fs from 'fs';
import path from 'path';

const TASKS_DIR = path.join(process.cwd(), '.tasks');
const RESULTS_DIR = path.join(process.cwd(), 'public', 'results');
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Delete expired task files and their result images.
 * Tasks older than MAX_AGE_MS are removed.
 */
export function runCleanup(): { tasksDeleted: number; imagesDeleted: number } {
  const now = Date.now();
  let tasksDeleted = 0;
  let imagesDeleted = 0;

  // Clean .tasks/
  if (fs.existsSync(TASKS_DIR)) {
    for (const file of fs.readdirSync(TASKS_DIR)) {
      if (!file.endsWith('.json')) continue;
      const filePath = path.join(TASKS_DIR, file);
      try {
        const stat = fs.statSync(filePath);
        if (now - stat.mtimeMs > MAX_AGE_MS) {
          // Also delete the associated result image
          const taskId = file.replace('.json', '');
          const imgPath = path.join(RESULTS_DIR, `${taskId}.jpg`);
          if (fs.existsSync(imgPath)) {
            fs.unlinkSync(imgPath);
            imagesDeleted++;
          }
          fs.unlinkSync(filePath);
          tasksDeleted++;
        }
      } catch {
        // Skip files we can't read
      }
    }
  }

  // Clean orphaned result images (no corresponding task file)
  if (fs.existsSync(RESULTS_DIR)) {
    for (const file of fs.readdirSync(RESULTS_DIR)) {
      if (!file.endsWith('.jpg')) continue;
      const taskId = file.replace('.jpg', '');
      const taskFile = path.join(TASKS_DIR, `${taskId}.json`);
      if (!fs.existsSync(taskFile)) {
        const imgPath = path.join(RESULTS_DIR, file);
        try {
          const stat = fs.statSync(imgPath);
          if (now - stat.mtimeMs > MAX_AGE_MS) {
            fs.unlinkSync(imgPath);
            imagesDeleted++;
          }
        } catch {
          // Skip
        }
      }
    }
  }

  return { tasksDeleted, imagesDeleted };
}

// Run cleanup every hour on the server
let cleanupTimer: ReturnType<typeof setInterval> | null = null;

export function startCleanupScheduler() {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(() => {
    const result = runCleanup();
    if (result.tasksDeleted > 0 || result.imagesDeleted > 0) {
      console.log(`[cleanup] deleted ${result.tasksDeleted} tasks, ${result.imagesDeleted} images`);
    }
  }, 60 * 60 * 1000); // every hour

  // Run once at startup
  runCleanup();
}
