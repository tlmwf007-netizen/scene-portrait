'use client';

// Simplified BetaGate — actual enforcement is in middleware.ts.
// This component just exists to prevent flash of content on pages
// that middleware already validated.
export default function BetaGate({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
