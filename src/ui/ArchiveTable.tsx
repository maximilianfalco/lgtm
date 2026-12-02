'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { elapsedMs, formatTime, type Difficulty, type Game } from '@/game/game';
import { LANGUAGES, type LanguageId } from '@/languages';
import { useSave } from '@/storage/useSave';
import { Button, ButtonLink, Eyebrow, Stamp, TrySquares } from './bits';
import { Icon } from './icons';
import { HowToPlay } from './modals';
import { pageFrom, pageList, pageQuery, paginate } from './paging';

type Case = { number: number; date: string; title: string; difficulty: Difficulty; language: LanguageId };
type Outcome = 'solved' | 'missed' | 'unopened';
type Filter = 'all' | Outcome;

const filed = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');

const outcome = (game?: Game): Outcome => (game?.status === 'solved' ? 'solved' : game?.status === 'missed' ? 'missed' : 'unopened');

const PAGE_SIZE = 20;
const PAGER_BUTTON =
  'min-w-9 rounded-md border px-2.5 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line';
const PAGER_IDLE = `${PAGER_BUTTON} border-line bg-surface hover:border-ink-faint`;
const PAGER_CURRENT = `${PAGER_BUTTON} border-ink bg-accent-soft font-semibold shadow-[0_2px_0_var(--color-ink)]`;

export function ArchiveTable({ cases, today }: { cases: Case[]; today: string }) {
  const save = useSave();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const router = useRouter();
  const params = useSearchParams();
  // The page lives in the url, so a reload or a shared link opens the same page and back goes to the last one.
  const setPage = (page: number, history: 'push' | 'replace' = 'replace') => {
    if (pageFrom(params.get('page')) !== page) router[history](pageQuery(params.toString(), page), { scroll: false });
  };
  const [howTo, setHowTo] = useState(false);
  // Today's daily game wins, then a replay of an old case.
  const gameFor = (c: Case) => save.daily[c.date]?.[c.language] ?? save.replays[c.date]?.[c.language];
  const counts = { solved: 0, missed: 0, unopened: 0 };
  for (const c of cases) counts[outcome(gameFor(c))]++;
  const shown = cases.filter(
    c => (filter === 'all' || outcome(gameFor(c)) === filter) && `#${c.number} ${c.title}`.toLowerCase().includes(query.toLowerCase()),
  );
  const { items: rows, page, pages } = paginate(shown, pageFrom(params.get('page')), PAGE_SIZE);
  const tableRef = useRef<HTMLDivElement>(null);
  const goTo = (next: number) => {
    setPage(next, 'push');
    tableRef.current?.scrollIntoView({ block: 'nearest' });
  };
  const filters: [Filter, string][] = [
    ['all', 'All'],
    ['solved', `Solved ${counts.solved}`],
    ['missed', `Missed ${counts.missed}`],
    ['unopened', `Not opened ${counts.unopened}`],
  ];

  if (!cases.length) {
    return (
      <main className="mx-auto w-full max-w-[960px] px-4 py-6">
        <Eyebrow>TypeScript · 0 cases on file</Eyebrow>
        <h1 className="mb-4 mt-1 text-2xl font-bold tracking-tight">Case archive</h1>
        <section className="flex flex-col items-center rounded-lg border border-dashed border-ink-faint bg-surface px-6 py-12 text-center">
          <Stamp text="Nothing on file" tone="ink" small />
          <h2 className="mb-2 mt-8 text-xl font-bold">No closed cases yet.</h2>
          <p className="max-w-[420px] text-ink-muted">Today&apos;s case is the first one on record. Solve it and it lands here with your time.</p>
          <div className="mt-6 flex w-full flex-col gap-3 md:w-auto md:flex-row">
            <ButtonLink href="/case" tone="primary">
              Open today&apos;s case
            </ButtonLink>
            <Button onClick={() => setHowTo(true)}>How to play</Button>
          </div>
        </section>
        {howTo && <HowToPlay onClose={() => setHowTo(false)} />}
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[960px] px-4 py-6">
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <Eyebrow>
            TypeScript · {cases.length} case{cases.length === 1 ? '' : 's'} on file
          </Eyebrow>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Case archive</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {filters.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setFilter(value);
                setPage(1);
              }}
              className={`rounded-md border px-3 py-1.5 text-sm ${filter === value ? 'border-ink bg-accent-soft font-semibold shadow-[0_2px_0_var(--color-ink)] hover:shadow-[0_3px_0_var(--color-ink)]' : 'border-line bg-surface hover:border-ink-faint'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-sm hover:border-ink-faint focus-within:border-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink max-md:w-full">
          <Icon name="search" className="size-4 text-ink-muted" />
          <input
            type="search"
            aria-label="Search cases"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search cases"
            className="w-40 bg-transparent outline-none max-md:flex-1"
          />
        </label>
      </div>
      <div ref={tableRef} className="scroll-mt-4 overflow-hidden rounded-lg border border-line bg-surface">
        <div className="grid grid-cols-[56px_1fr_auto] gap-3 border-b border-line bg-surface-sunk px-4 py-2 font-mono text-xs text-ink-muted md:grid-cols-[56px_100px_1fr_50px_70px_160px]">
          <span>case</span>
          <span className="max-md:hidden">filed</span>
          <span>pull request</span>
          <span className="max-md:hidden">lang</span>
          <span className="max-md:hidden">level</span>
          <span className="text-right">your result</span>
        </div>
        <div>
          {rows.map((c, index) => {
            const game = gameFor(c);
            const result = outcome(game);
            return (
              <Link
                key={c.date}
                href={c.date === today ? '/case' : `/archive/${c.date}`}
                className={`grid grid-cols-[56px_1fr_auto] items-center gap-3 px-4 py-3 hover:bg-surface-sunk md:grid-cols-[56px_100px_1fr_50px_70px_160px] ${index < rows.length - 1 ? 'border-b border-line' : ''}`}
              >
                <span className="font-mono font-bold">#{c.number}</span>
                <span className="font-mono text-xs text-ink-muted max-md:hidden">{filed(c.date)}</span>
                <span className="truncate text-sm">{c.title}</span>
                <span className="w-fit rounded-sm bg-surface-sunk px-1.5 font-mono text-xs max-md:hidden">{LANGUAGES[c.language].short}</span>
                <span className="font-mono text-xs text-ink-muted max-md:hidden">{c.difficulty}</span>
                <span className="flex items-center justify-end gap-2 font-mono text-xs">
                  <TrySquares tries={game?.tries ?? []} />
                  {result === 'unopened' ? (
                    <span className="font-semibold">{game?.status === 'playing' ? 'in progress' : 'not opened'}</span>
                  ) : (
                    <span className="text-ink-muted">
                      {result === 'solved' ? `in ${game!.tries.length}` : 'missed'} · {formatTime(elapsedMs(game!, 0))}
                    </span>
                  )}
                </span>
              </Link>
            );
          })}
        </div>
        {!shown.length && (
          <p className="px-4 py-10 text-center text-sm text-ink-muted">
            No cases match.
          </p>
        )}
      </div>
      {pages > 1 && (
        <nav aria-label="Archive pages" className="mt-3 flex flex-wrap items-center justify-center gap-1 font-mono text-sm">
          <button type="button" onClick={() => goTo(page - 1)} disabled={page === 1} className={PAGER_IDLE}>
            Prev
          </button>
          {pageList(page, pages).map((p, i) =>
            p === 'gap' ? (
              <span key={`gap-${i}`} className="px-1 text-ink-muted">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => goTo(p)}
                aria-label={`Page ${p}`}
                aria-current={p === page ? 'page' : undefined}
                className={p === page ? PAGER_CURRENT : PAGER_IDLE}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" onClick={() => goTo(page + 1)} disabled={page === pages} className={PAGER_IDLE}>
            Next
          </button>
        </nav>
      )}
      <p className="mt-3 font-mono text-xs text-ink-muted">Old cases can be played any time. They do not change your streak.</p>
    </main>
  );
}
