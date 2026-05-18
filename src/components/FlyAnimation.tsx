'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

interface FlyInstance {
  id: string;
  startRect: DOMRect;
}

interface Props {
  instances: FlyInstance[];
  onComplete: (id: string) => void;
}

function getTargetRect(): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 300, y: 28 };
  // Find the "我的出片" tab button
  const buttons = document.querySelectorAll('nav button');
  for (const btn of buttons) {
    if (btn.textContent?.includes('我的出片')) {
      const rect = btn.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  }
  // Fallback
  return { x: 100, y: window.innerHeight - 100 };
}

function FlyItem({ instance, onComplete }: { instance: FlyInstance; onComplete: (id: string) => void }) {
  const prefersReduced = useReducedMotion();

  const startX = instance.startRect.left + instance.startRect.width / 2;
  const startY = instance.startRect.top + instance.startRect.height / 2;
  const startW = instance.startRect.width;
  const startH = instance.startRect.height;

  const target = getTargetRect();
  const endX = target.x;
  const endY = target.y;

  if (prefersReduced) {
    setTimeout(() => onComplete(instance.id), 300);
    return null;
  }

  return (
    <motion.div
      initial={{
        x: startX - startW / 2,
        y: startY - startH / 2,
        width: startW,
        height: startH,
        borderRadius: 12,
        opacity: 0.9,
        position: 'fixed',
        top: 0,
        left: 0,
        zIndex: 9999,
        backgroundColor: '#0071e3',
        pointerEvents: 'none',
      }}
      animate={{
        borderRadius: ['12px', '12px', '50%'],
        width: [startW, startW * 0.5, 36],
        height: [startH, startH * 0.5, 36],
        x: [startX - startW / 2, (startX + endX) / 2 - startW * 0.25, endX - 18],
        y: [startY - startH / 2, Math.min(startY, endY) - 50, endY - 18],
        opacity: [0.9, 0.85, 0.7],
      }}
      transition={{
        duration: 0.5,
        times: [0, 0.4, 1],
        ease: ['easeOut', 'easeInOut'],
      }}
      onAnimationComplete={() => onComplete(instance.id)}
    />
  );
}

export default function FlyAnimation({ instances, onComplete }: Props) {
  return (
    <AnimatePresence>
      {instances.map((inst) => (
        <FlyItem key={inst.id} instance={inst} onComplete={onComplete} />
      ))}
    </AnimatePresence>
  );
}
