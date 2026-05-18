export type TabKey = 'mine' | 'all' | 'travel' | 'ceremony' | 'career' | 'social';

export type UploadStatus = 'idle' | 'uploading' | 'success' | 'error';

export type TaskStatus = 'queued' | 'prompting' | 'generating' | 'completed' | 'failed' | 'cancelled';

export type WeddingStyle = 'chinese' | 'western' | null;

export interface AvatarImage {
  file: File | null;
  previewUrl: string | null;
  uploadStatus: UploadStatus;
  uploadedUrl: string | null;
}

export interface TaskItem {
  id: string;
  sceneText: string;
  avatarUrl: string | null;
  status: TaskStatus;
  resultUrl: string | null;
  progress: number;
  message: string;
  createdAt: number;
}

export interface WorkItem {
  id: string;
  sceneText: string;
  coverUrl: string;
  avatarUrl: string | null;
  ratio: string;
  createdAt: number;
}

export interface PresetCase {
  id: string;
  category: TabKey;
  sceneName: string;
  sceneText: string;
  promptText: string;
  coverUrl: string;
  isPreset: true;
}

export type GalleryItem = WorkItem | PresetCase;

export function isWorkItem(item: GalleryItem): item is WorkItem {
  return 'isPreset' in item === false;
}

export function isPresetCase(item: GalleryItem): item is PresetCase {
  return 'isPreset' in item && item.isPreset === true;
}
