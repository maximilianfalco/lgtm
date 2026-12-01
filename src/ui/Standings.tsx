'use client';

import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { useRef } from 'react';
import { formatTime } from '@/game/game';
import type { Standing } from '@/leaderboard/client';

const ROW_PX = 41;

export function Standings({ rows }: { rows: Standing[] }) {
  const listRef = useRef<HTMLOListElement>(null);
  const list = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => ROW_PX,
    overscan: 8,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  });

  return (
    <section className="mt-6 overflow-hidden rounded-lg border border-line bg-surface" aria-label="Today's solvers">
      <div className="grid grid-cols-[56px_1fr_70px_56px] gap-3 border-b border-line bg-surface-sunk px-4 py-2 font-mono text-xs text-ink-muted">
        <span>rank</span>
        <span>name</span>
        <span className="text-right">time</span>
        <span className="text-right">tries</span>
      </div>
      {rows.length ? (
        <ol ref={listRef} className="relative" style={{ height: list.getTotalSize() }}>
          {list.getVirtualItems().map(item => {
            const row = rows[item.index];
            return (
              <li
                key={item.key}
                data-index={item.index}
                ref={list.measureElement}
                className={`absolute inset-x-0 grid grid-cols-[56px_1fr_70px_56px] items-center gap-3 border-b border-line px-4 py-2 text-sm ${row.you ? 'bg-accent-soft font-semibold' : ''}`}
                style={{ transform: `translateY(${item.start - list.options.scrollMargin}px)` }}
              >
                <span className="font-mono text-ink-muted">{row.rank}</span>
                <span className="truncate">
                  {row.name}
                  {row.you && <span className="ml-2 rounded-sm bg-ink px-1.5 font-mono text-[11px] font-bold text-surface">YOU</span>}
                </span>
                <span className="text-right font-mono">{formatTime(row.timeMs)}</span>
                <span className="text-right font-mono">{row.tries}</span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="px-4 py-6 text-sm text-ink-muted">Nobody has solved today&apos;s case yet.</p>
      )}
    </section>
  );
}
