'use client';

import { useEffect, type ReactNode } from 'react';
import { Button, Eyebrow } from './bits';
import { Icon } from './icons';

export function Modal({ title, eyebrow, onClose, children }: { title: string; eyebrow?: string; onClose: () => void; children: ReactNode }) {
  // A document listener, so Escape works wherever focus is (another autoFocus can pull it out of the dialog).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        autoFocus
        onClick={e => e.stopPropagation()}
        className="max-h-[90dvh] w-full overflow-y-auto rounded-t-lg border border-ink bg-surface p-6 shadow-[0_4px_0_var(--color-ink)] outline-none md:max-w-[600px] md:rounded-lg"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            {eyebrow && <Eyebrow className="mb-1">{eyebrow}</Eyebrow>}
            <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
          </div>
          <Button aria-label="Close" onClick={onClose} className="size-8 px-0! py-0!">
            <Icon name="close" />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
