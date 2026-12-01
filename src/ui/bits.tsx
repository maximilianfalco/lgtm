import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import type { Try } from '@/game/game';
import { highlight } from './highlight';
import { Icon } from './icons';

const TONES = {
  primary: 'border-ink bg-accent text-accent-ink shadow-[0_3px_0_var(--color-ink)] not-disabled:hover:-translate-y-px not-disabled:hover:shadow-[0_4px_0_var(--color-ink)]',
  secondary:
    'border-line bg-surface text-ink shadow-[0_2px_0_var(--color-line)] not-disabled:hover:-translate-y-px not-disabled:hover:border-ink-faint not-disabled:hover:shadow-[0_3px_0_var(--color-ink-faint)]',
  ghost: 'border-transparent bg-transparent text-ink-muted hover:text-ink',
};
const buttonClass = (tone: keyof typeof TONES, className = '') =>
  `inline-flex items-center justify-center gap-2 rounded-md border px-4 py-2 text-sm font-semibold transition motion-reduce:transition-none active:translate-y-px active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${TONES[tone]} ${className}`;

export const Button = ({ tone = 'secondary', className, ...props }: ComponentProps<'button'> & { tone?: keyof typeof TONES }) => (
  <button type="button" className={buttonClass(tone, className)} {...props} />
);

export const ButtonLink = ({ tone = 'secondary', className, ...props }: ComponentProps<typeof Link> & { tone?: keyof typeof TONES }) => (
  <Link className={buttonClass(tone, className)} {...props} />
);

export const Logo = () => (
  <Link
    href="/"
    className="inline-block -rotate-2 rounded-sm bg-accent px-2 py-0.5 font-mono text-lg font-extrabold text-accent-ink transition hover:rotate-0 motion-reduce:transition-none"
  >
    lgtm
  </Link>
);

export const Eyebrow = ({ children, className = 'text-ink-muted' }: { children: ReactNode; className?: string }) => (
  <p className={`font-mono text-xs uppercase tracking-[0.12em] ${className}`}>{children}</p>
);

export function Stamp({ text, tone, small }: { text: string; tone: 'add' | 'remove' | 'ink'; small?: boolean }) {
  const color = { add: 'text-add border-add', remove: 'text-remove border-remove', ink: 'text-ink-muted border-ink-muted' }[tone];
  return (
    <span className={`stamp-in inline-block -rotate-[4deg] rounded-sm border p-0.5 ${color}`}>
      <span
        className={`block whitespace-nowrap rounded-[2px] border-[3px] font-mono font-extrabold uppercase tracking-[0.18em] ${color} ${small ? 'px-2 py-0.5 text-xs' : 'px-4 py-1.5 text-lg'}`}
      >
        {text}
      </span>
    </span>
  );
}

export function TrySquares({ tries, size = 'sm' }: { tries: Try[]; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'size-3' : 'size-3.5';
  return (
    <span className="inline-flex gap-1">
      {[0, 1, 2].map(i => {
        const t = tries[i];
        const fill = !t ? 'border-ink-faint bg-surface' : t.hit ? 'border-add bg-add' : 'border-remove bg-remove';
        return <span key={i} className={`${box} rounded-[3px] border ${fill}`} />;
      })}
    </span>
  );
}

export function Code({ text }: { text: string }) {
  return (
    <>
      {highlight(text).map((segment, i) => (
        <span
          key={i}
          className={segment.kind === 'keyword' ? 'text-syntax-keyword' : segment.kind === 'string' ? 'text-syntax-string' : undefined}
        >
          {segment.text}
        </span>
      ))}
    </>
  );
}

export function Modal({ title, eyebrow, onClose, children }: { title: string; eyebrow?: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        autoFocus
        onKeyDown={e => e.key === 'Escape' && onClose()}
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
