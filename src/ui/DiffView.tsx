import type { ReactNode } from 'react';
import type { DiffRow } from '@/puzzle/puzzle';
import { Code } from './bits';

export type RowMark = 'selected' | 'wrong' | 'culprit';
export type RowExtras = { mark?: RowMark; onClick?: () => void; overlay?: ReactNode; below?: ReactNode };

const ROW_BG = { add: 'bg-add-soft', del: 'bg-remove-soft', ctx: '' };
const MARK = {
  selected: 'bg-accent-soft shadow-[inset_0_1px_0_var(--color-accent),inset_0_-1px_0_var(--color-accent)] before:bg-accent',
  culprit: 'bg-accent-soft shadow-[inset_0_1px_0_var(--color-add),inset_0_-1px_0_var(--color-add)] before:bg-add',
  wrong: 'shadow-[inset_0_1px_0_var(--color-remove),inset_0_-1px_0_var(--color-remove)] before:bg-remove [&_code]:line-through',
};

/** A unified diff. `extras` decides how each row looks and what sits on or under it. */
export function DiffView({ rows, extras = () => ({}) }: { rows: DiffRow[]; extras?: (row: DiffRow) => RowExtras }) {
  return (
    <div className="py-2 font-mono text-[13px] leading-5">
      {rows.map((row, i) => {
        const { mark, onClick, overlay, below } = extras(row);
        const number = row.kind === 'del' ? row.oldNo : row.newNo;
        const sign = { add: '+', del: '-', ctx: ' ' }[row.kind];
        return (
          <div key={i}>
            <div
              role={onClick ? 'button' : undefined}
              tabIndex={onClick ? 0 : undefined}
              onClick={onClick}
              onKeyDown={onClick && (e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick()))}
              className={`relative flex before:absolute before:inset-y-0 before:left-0 before:w-[3px] ${mark ? MARK[mark] : `${ROW_BG[row.kind]} before:bg-transparent`} ${onClick ? 'cursor-pointer hover:before:bg-ink-faint focus-visible:-outline-offset-2' : ''}`}
            >
              <span className="w-8 shrink-0 select-none pr-2 text-right text-ink-faint md:w-12">{number}</span>
              <span className={`w-4 shrink-0 select-none ${row.kind === 'add' ? 'text-add' : row.kind === 'del' ? 'text-remove' : ''}`}>
                {sign}
              </span>
              <code className={`min-w-0 flex-1 whitespace-pre-wrap break-words pr-4 ${row.kind === 'del' ? 'text-ink-muted' : ''}`}>
                <Code text={row.text || ' '} />
              </code>
              {overlay}
            </div>
            {below}
          </div>
        );
      })}
    </div>
  );
}

export function DiffCard({ file, rows, note, children }: { file: string; rows: DiffRow[]; note?: ReactNode; children: ReactNode }) {
  const added = rows.filter(r => r.kind === 'add').length;
  const removed = rows.filter(r => r.kind === 'del').length;
  return (
    <section className="rounded-lg border border-line bg-surface">
      <header className="flex flex-wrap items-center gap-3 rounded-t-lg border-b border-line bg-surface-sunk px-4 py-2.5 font-mono text-[13px]">
        <span>{file}</span>
        <span className="text-add">+{added}</span>
        <span className="text-remove">-{removed}</span>
        {note && <span className="ml-auto font-sans text-sm text-ink-muted max-md:hidden">{note}</span>}
      </header>
      {children}
    </section>
  );
}
