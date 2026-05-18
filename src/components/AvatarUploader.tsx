'use client';

import Image from 'next/image';
import { useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { ALLOWED_IMAGE_TYPES, MAX_AVATAR_SIZE_MB } from '@/lib/constants';
import { uploadAvatar } from '@/lib/api';

export default function AvatarUploader() {
  const avatarImage = useAppStore((s) => s.avatarImage);
  const setAvatarImage = useAppStore((s) => s.setAvatarImage);
  const removeAvatar = useAppStore((s) => s.removeAvatar);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      alert('仅支持 JPG、PNG、WEBP 格式');
      return;
    }
    if (file.size > MAX_AVATAR_SIZE_MB * 1024 * 1024) {
      alert(`图片需≤${MAX_AVATAR_SIZE_MB}MB`);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setAvatarImage({ file, previewUrl, uploadStatus: 'uploading' });

    try {
      const result = await uploadAvatar(file);
      setAvatarImage({ uploadStatus: 'success', uploadedUrl: result.url });
    } catch {
      setAvatarImage({ uploadStatus: 'error' });
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  };

  if (avatarImage.uploadStatus === 'success' && avatarImage.previewUrl) {
    return (
      <div
        className="relative flex-shrink-0 w-9 h-9 rounded-full cursor-pointer group"
        title="点击移除形象照"
      >
        <Image
          src={avatarImage.previewUrl}
          alt="形象照"
          fill
          className="object-cover rounded-full"
        />
        <div
          onClick={removeAvatar}
          className="absolute inset-0 rounded-full bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="white"
            strokeWidth="2.5"
            className="opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-shrink-0">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={onFileChange}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={avatarImage.uploadStatus === 'uploading'}
        className={`w-9 h-9 rounded-full border-[1.5px] border-dashed flex items-center justify-center transition-colors
          ${avatarImage.uploadStatus === 'error'
            ? 'border-red-400 bg-red-50'
            : 'border-[#d0d0d0] hover:border-[#666]'
          }
          ${avatarImage.uploadStatus === 'uploading' ? 'animate-pulse border-gray-300' : ''}
        `}
        title={
          avatarImage.uploadStatus === 'error'
            ? '上传失败，点击重试'
            : '上传形象照'
        }
      >
        {avatarImage.uploadStatus === 'error' ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#e74c3c" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        ) : (
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke={avatarImage.uploadStatus === 'uploading' ? '#ccc' : '#bbb'}
            strokeWidth="1.5"
            strokeLinecap="round"
            className={avatarImage.uploadStatus === 'uploading' ? '' : 'hover:stroke-[#666]'}
          >
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        )}
      </button>
    </div>
  );
}
