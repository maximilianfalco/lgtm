'use client';

import { useSave } from '@/storage/useSave';

export function ThemeRoot({ children }: { children: React.ReactNode }) {
  const { theme, reduceMotion } = useSave().settings;
  return (
    <div
      data-theme={theme}
      data-motion={reduceMotion ? 'off' : 'on'}
      className="flex min-h-dvh flex-col bg-ground text-ink"
    >
      {children}
    </div>
  );
}
