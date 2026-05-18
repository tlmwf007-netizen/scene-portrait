'use client';

import ErrorBoundary from './ErrorBoundary';
import type { ReactNode } from 'react';

export default function AppErrorBoundary({ children }: { children: ReactNode }) {
  return <ErrorBoundary>{children}</ErrorBoundary>;
}
