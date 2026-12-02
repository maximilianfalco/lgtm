'use client';

import { Suspense, use } from 'react';
import { elapsedMs, formatTime, leadCostMs } from '@/game/game';
import { MIN_SOLVERS, fetchPercentile, type Bucket, type Standing } from '@/leaderboard/client';
import { useSave } from '@/storage/useSave';
import { ButtonLink, Eyebrow, Stamp } from './bits';
import { useHydrated } from './hooks';
import { Standings } from './Standings';
import type { TodayMeta } from './TopBar';

const skeleton = <div className="h-[334px] rounded-lg border border-line bg-surface" />;

export function Leaderboard({ today }: { today: TodayMeta }) {
  const hydrated = useHydrated();
  return (
    <main className="mx-auto w-full max-w-[960px] px-4 py-6">
      <Eyebrow>Case file #{today.number} · TypeScript · today</Eyebrow>
      <h1 className="mb-4 mt-1 text-2xl font-bold tracking-tight">Leaderboard</h1>
      {hydrated ? (
        <Suspense fallback={skeleton}>
          <Board date={today.date} />
        </Suspense>
      ) : (
        skeleton
      )}
    </main>
  );
}

const bucketLabel = (b: Bucket) => formatTime(b.toMs);

const GHOST_BARS = [
  ['0:30', 12],
  ['1:00', 27],
  ['1:30', 46],
  ['2:00', 65],
  ['2:30', 69],
  ['3:00', 50],
  ['3:30', 31],
  ['4:00+', 19],
] as const;

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div>
    <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">{label}</dt>
    <dd className="font-mono text-lg">{value}</dd>
  </div>
);

const privacyNote = (
  <p className="mt-4 px-2 text-sm text-ink-muted">
    Logged in players show their username. Everyone else shows as an anonymous animal. Only the first attempt counts, and archive replays never do.
  </p>
);

function TooEarly({ solvers, myTime, standings }: { solvers: number; myTime: string; standings: Standing[] }) {
  return (
    <>
      <section className="grid overflow-hidden rounded-lg border border-line bg-surface md:grid-cols-[300px_1fr]">
        <div className="flex flex-col gap-3 border-line p-6 max-md:border-b md:border-r">
          <div className="flex items-start justify-between gap-3 md:flex-col-reverse md:justify-end">
            <h2 className="text-xl font-bold leading-tight md:text-2xl">Not enough solvers yet.</h2>
            <Stamp text="Too early" tone="ink" small />
          </div>
          <p className="text-sm text-ink-muted">Shows once {MIN_SOLVERS} people solve today&apos;s case. Your time is in and counts.</p>
          <dl className="mt-auto flex gap-6 border-t border-line pt-4 max-md:mt-1">
            <Stat label="your time" value={myTime} />
            <Stat label="solvers so far" value={`${solvers} of ${MIN_SOLVERS}`} />
          </dl>
        </div>
        <div className="p-6">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-ink-muted">Today&apos;s solve times</p>
            <p className="font-mono text-xs text-ink-faint max-md:hidden">check back later today</p>
          </div>
          <div className="flex h-[200px] items-end gap-2 border-b border-ink md:h-[260px]">
            {GHOST_BARS.map(([label, height]) => (
              <div key={label} className="flex-1 rounded-t-sm border border-dashed border-line bg-surface" style={{ height: `${height}%` }} />
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            {GHOST_BARS.map(([label]) => (
              <span key={label} className="flex-1 text-center font-mono text-xs text-ink-muted">
                {label}
              </span>
            ))}
          </div>
        </div>
      </section>
      <Standings rows={standings} />
      {privacyNote}
    </>
  );
}

function Board({ date }: { date: string }) {
  const result = use(fetchPercentile(date));
  const game = useSave().daily[date]?.typescript;
  const myMs = game?.status === 'solved' ? elapsedMs(game, 0) : undefined;

  if (result.status === 'unavailable') {
    return (
      <section className="rounded-lg border border-dashed border-line bg-surface p-8">
        <p className="text-lg font-semibold">The leaderboard is not available right now.</p>
        <p className="mt-1 text-ink-muted">Your game is safe. Try again in a minute.</p>
      </section>
    );
  }
  if (result.status === 'too-few') {
    const played = game?.status === 'solved' || game?.status === 'missed';
    return <TooEarly solvers={result.solvers} myTime={played ? formatTime(elapsedMs(game, 0)) : '-'} standings={result.standings} />;
  }

  const top = Math.max(...result.buckets.map(b => b.count));
  const mine = myMs === undefined ? -1 : result.buckets.findIndex(b => myMs >= b.fromMs && myMs < b.toMs);
  return (
    <>
      <section className="grid overflow-hidden rounded-lg border border-line bg-surface md:grid-cols-[300px_1fr]">
        <div className="flex flex-col border-line p-6 max-md:border-b md:border-r">
          {game?.status === 'solved' && result.percentile !== null ? (
            <>
              <p className="text-ink-muted">Faster than</p>
              <p className="text-[88px] font-extrabold leading-none tracking-tight">
                {result.percentile}
                <span className="text-4xl">%</span>
              </p>
              <p className="text-lg font-semibold">of today&apos;s solvers</p>
            </>
          ) : game?.status === 'solved' || game?.status === 'missed' ? (
            <p className="text-xl font-bold">{game.status === 'solved' ? 'Your time was not ranked.' : 'You did not close this one.'}</p>
          ) : (
            <>
              <p className="text-xl font-bold">Close today&apos;s case to see where you land.</p>
              <ButtonLink href="/case" tone="primary" className="mt-4 w-fit">
                Open today&apos;s case
              </ButtonLink>
            </>
          )}
          {game && game.status !== 'unopened' && game.status !== 'playing' && (
            <dl className="mt-auto flex gap-8 border-t border-line pt-4 max-md:mt-6">
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">your time</dt>
                <dd className="font-mono text-lg">{formatTime(elapsedMs(game, 0))}</dd>
              </div>
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">leads</dt>
                <dd className="font-mono text-lg">
                  {game.leadsUsed}
                  {game.leadsUsed ? `, +${leadCostMs(game.leadsUsed) / 1000}s` : ''}
                </dd>
              </div>
            </dl>
          )}
        </div>
        <div className="p-6">
          <div className="mb-6 flex flex-wrap justify-between gap-2">
            <p className="font-semibold">Today&apos;s solve times</p>
            <p className="font-mono text-xs text-ink-muted">solvers per 30 seconds, lead cost included</p>
          </div>
          <div className="flex h-[200px] items-end gap-1.5 border-b border-ink">
            {result.buckets.map((b, i) => (
              <div key={b.fromMs} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                {i === mine && <span className="rounded-sm bg-ink px-1.5 font-mono text-[11px] font-bold text-surface">YOU</span>}
                <span className="font-mono text-xs text-ink-muted">{b.count}</span>
                <div
                  className={`w-full rounded-t-sm border ${i === mine ? 'border-ink bg-accent' : 'border-line bg-surface-sunk'}`}
                  style={{ height: `${(b.count / top) * 75}%` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5">
            {result.buckets.map((b, i) => (
              <span key={b.fromMs} className={`flex-1 text-center font-mono text-xs ${i === mine ? 'font-bold' : 'text-ink-muted'}`}>
                {bucketLabel(b)}
              </span>
            ))}
          </div>
        </div>
      </section>
      <dl className="mt-5 flex flex-wrap gap-10 px-2">
        {[
          ['solvers today', String(result.solvers)],
          ['median time', formatTime(result.medianMs)],
          ['solved on first accusation', `${Math.round(result.firstTryRate * 100)}%`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">{label}</dt>
            <dd className="font-mono text-lg">{value}</dd>
          </div>
        ))}
      </dl>
      <Standings rows={result.standings} />
      {privacyNote}
    </>
  );
}
