import type { Metadata } from 'next';
import AppErrorBoundary from '@/components/AppErrorBoundary';
import BetaGate from '@/components/BetaGate';
import './globals.css';

export const metadata: Metadata = {
  title: '随片 EveryPic — 随时随地，去出片',
  description: '上传您的单人全身照，我们为您搞定一切。覆盖旅行、社交、职业、仪式四大场景。',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full antialiased" style={{ WebkitTouchCallout: 'none' }}>
      <body className="min-h-full flex flex-col">
        <AppErrorBoundary><BetaGate>{children}</BetaGate></AppErrorBoundary>
      </body>
    </html>
  );
}
