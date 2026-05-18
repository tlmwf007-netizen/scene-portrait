'use client';

import { useState, useCallback } from 'react';
import { useAppStore } from '@/store/useAppStore';
import Image from 'next/image';
import InputBar from './InputBar';

export default function HeroSection() {
  const avatarImage = useAppStore((s) => s.avatarImage);
  const hasAvatar = avatarImage.uploadStatus === 'success' && avatarImage.previewUrl;
  const [mouse, setMouse] = useState({ x: 0.5, y: 0.5 });

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMouse({ x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height });
  }, []);

  const handleMouseLeave = useCallback(() => {
    setMouse({ x: 0.5, y: 0.5 });
  }, []);

  // Map mouse position (0-1) to subtle orbit offsets
  const ox = (mouse.x - 0.5) * 30;
  const oy = (mouse.y - 0.5) * 30;

  return (
    <section
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex flex-col items-center justify-center overflow-hidden pt-12 pb-10 md:pt-40 md:pb-28 md:-mt-12"
    >
      {/* Deep base */}
      <div className="absolute inset-0 bg-[#06060b]" />

      {/* Floating orbs — follow mouse */}
      <div className="absolute inset-0 overflow-hidden">
        <div
          className="absolute w-[800px] h-[800px] rounded-full bg-[#0071e3] opacity-[0.04] blur-[140px] animate-orb"
          style={{ top: '-25%', right: '-15%', transform: `translate(${-ox * 0.5}px, ${oy * 0.5}px)`, transition: 'transform 2s ease-out' }}
        />
        <div
          className="absolute w-[600px] h-[600px] rounded-full bg-[#5e5ce6] opacity-[0.04] blur-[120px] animate-orb--slow"
          style={{ bottom: '-20%', left: '-15%', transform: `translate(${ox * 0.5}px, ${-oy * 0.5}px)`, transition: 'transform 2s ease-out' }}
        />
        <div
          className="absolute w-[400px] h-[400px] rounded-full bg-[#30d158] opacity-[0.04] blur-[100px] animate-orb--slow"
          style={{ top: '35%', left: '50%', transform: `translate(${ox * 0.6}px, ${oy * 0.6}px)`, transition: 'transform 1.5s ease-out' }}
        />
        <div
          className="absolute w-[300px] h-[300px] rounded-full bg-[#ff375f] opacity-[0.04] blur-[100px]"
          style={{ top: '15%', left: '15%', transform: `translate(${-ox * 0.4}px, ${-oy * 0.4}px)`, animationDuration: '28s', transition: 'transform 1.5s ease-out' }}
        />
        <div
          className="absolute w-[250px] h-[250px] rounded-full bg-[#0071e3] opacity-[0.04] blur-[80px] animate-orb--slow"
          style={{ bottom: '25%', right: '20%', transform: `translate(${-ox * 0.5}px, ${oy * 0.5}px)`, transition: 'transform 1.5s ease-out' }}
        />
        {/* Central glow */}
        <div
          className="absolute w-[500px] h-[300px] rounded-full bg-gradient-to-r from-[#0071e3]/6 via-[#5e5ce6]/6 to-[#0071e3]/6 blur-[100px]"
          style={{ top: '50%', left: '50%', marginLeft: '-250px', marginTop: '-150px', transform: `translate(${ox * 0.25}px, ${oy * 0.25}px)`, transition: 'transform 1.5s ease-out' }}
        />
      </div>

      {/* Grid */}
      <div
        className="absolute inset-0 opacity-[0.02]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.25) 1px, transparent 1px)',
          backgroundSize: '60px 60px',
          maskImage: 'radial-gradient(ellipse 80% 70% at 50% 100%, black 15%, transparent 70%)',
          WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 100%, black 15%, transparent 70%)',
        }}
      />

      {/* Vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(6,6,11,0.6)_100%)]" />

      {/* Avatar background */}
      {hasAvatar && (
        <div className="absolute inset-0">
          <Image
            src={avatarImage.previewUrl!}
            alt="" fill priority
            className="object-cover opacity-25 scale-105 blur-md"
            unoptimized
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#06060b]/70 via-[#06060b]/40 to-[#06060b]/90" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06060b] via-transparent to-[#06060b]/30" />
        </div>
      )}

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center px-5 md:px-6 w-full max-w-[660px] mt-0 md:-mt-[30px]">
        <h1 className="animate-slide-up text-[36px] md:text-[64px] lg:text-[80px] font-bold text-white text-center leading-[1.12] tracking-[-0.03em] mb-4 md:mb-5">
          随时随地，去出片
        </h1>

        <div className="animate-slide-up animate-slide-up--2 w-full">
          <p className="text-sm md:text-base text-white text-center mb-8 tracking-wide leading-relaxed">
            上传您的单人全身照，我们为您搞定一切
            <br />
            <span className="text-white/40 text-xs mt-1 inline-flex items-center gap-1.5">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" className="text-white/35"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
              根据场景搭配服装，效果更好
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" className="text-white/35"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
            </span>
          </p>
          <InputBar />
        </div>
      </div>
    </section>
  );
}
