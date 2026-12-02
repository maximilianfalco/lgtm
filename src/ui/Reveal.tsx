'use client';

import { caseProps, type Event } from '@/analytics/events';
import { track } from '@/analytics/track';
import Link from 'next/link';
import { Suspense, use, useState } from 'react';
import { elapsedMs, formatTime, leadCostMs, shareText, type Game } from '@/game/game';
import { msUntilNextCase } from '@/game/record';
import { fetchPercentile, percentileText } from '@/leaderboard/client';
import { diffRows, spot, prFiles, type Puzzle } from '@/puzzle/puzzle';
import { savedStreaks } from '@/storage/save';
import { useSave } from '@/storage/useSave';
import { Button, ButtonLink, Code, Eyebrow, Stamp, TrySquares } from './bits';
import type { Kind } from './CaseView';
import { TimerPill } from './CaseView';
import { DiffCard, DiffView } from './DiffView';
import { useNow } from './hooks';
import { Icon } from './icons';
import { REASON_LABELS } from './labels';
import { countdown } from './modals';
import { RichText } from './RichText';

export function Reveal({ puzzle, kind, game }: { puzzle: Puzzle; kind: Kind; game: Game }) {
  const solved = game.status === 'solved';
  const time = elapsedMs(game, 0);
  const files = prFiles(puzzle);
  const { line, reason } = puzzle.answer;
  // In a multi-file PR the note names the culprit's file too.
  const culprit = spot(files.length > 1 ? puzzle.file : undefined, line);

  return (
    <main className="mx-auto w-full max-w-[960px] px-4 py-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <Eyebrow className={solved ? 'text-add' : 'text-remove'}>
            Case file #{puzzle.number} · {solved ? `closed in ${formatTime(time)}` : 'not closed'}
          </Eyebrow>
          <h1 className="mt-1 text-xl font-bold tracking-tight md:text-2xl">{puzzle.title}</h1>
        </div>
        <Stamp text={solved ? 'Case closed' : 'Unsolved'} tone={solved ? 'add' : 'remove'} />
      </div>

      <div className="space-y-4">
        {files.map(f => {
          const rows = diffRows(f.before, f.after);
          const file = f.main ? undefined : f.file;
          const wrong = new Set(game.tries.filter(t => !t.hit && t.file === file).map(t => t.line));
          return (
            <DiffCard key={f.file} file={f.file} rows={rows} note={f.main && `The culprit was ${culprit}.`}>
              <DiffView
                rows={rows}
                extras={row => {
                  if (row.kind === 'del') return {};
                  if (f.main && row.newNo === line)
                    return { mark: 'culprit', below: <ReviewerComment line={line} reason={REASON_LABELS[reason]} text={puzzle.comment} /> };
                  return { mark: wrong.has(row.newNo) ? 'wrong' : undefined };
                }}
              />
            </DiffCard>
          );
        })}
      </div>

      <div className="mt-5 grid items-start gap-5 md:grid-cols-[1fr_330px]">
        <div className="space-y-4">
          <section className="rounded-lg border border-line bg-surface">
            <header className="flex items-baseline gap-3 border-b border-line px-4 py-2.5">
              <span className="text-sm font-semibold">The fix</span>
              <span className="font-mono text-xs text-ink-muted">one line</span>
            </header>
            <DiffView rows={diffRows(puzzle.after, puzzle.fixed).filter(r => r.kind !== 'ctx')} />
          </section>
          <Proof puzzle={puzzle} />
        </div>
        <div className="space-y-3">
          <Result puzzle={puzzle} kind={kind} game={game} time={time} />
          <ShareButton text={shareText(puzzle, game)} event={['case_shared', caseProps(puzzle, kind)]} />
          {kind === 'daily' && (
            <Suspense fallback={<div className="h-[54px] rounded-lg border border-line bg-surface" />}>
              <PercentileRow date={puzzle.date} solved={solved} />
            </Suspense>
          )}
          <NextCase />
        </div>
      </div>
    </main>
  );
}

function ReviewerComment({ line, reason, text }: { line: number; reason: string; text: string }) {
  return (
    <div className="bg-accent-soft/40 px-4 py-3 font-sans md:pl-16">
      <div className="overflow-hidden rounded-lg border border-ink bg-surface shadow-[0_3px_0_var(--color-ink)]">
        <div className="flex items-center gap-2 border-b border-line bg-surface-sunk px-3 py-2 text-sm">
          <span className="flex size-5 items-center justify-center rounded-sm bg-ink text-accent">
            <Icon name="check" className="size-3.5" />
          </span>
          <span className="font-semibold">a good reviewer</span>
          <span className="text-ink-muted">commented on line {line}</span>
          <span className="ml-auto rounded-sm border border-ink bg-accent-soft px-2 font-mono text-xs lowercase">{reason}</span>
        </div>
        <RichText text={text} className="px-3 py-3 text-sm" />
      </div>
    </div>
  );
}

function Proof({ puzzle }: { puzzle: Puzzle }) {
  const testFile = puzzle.file.split('/').at(-1)!.replace(/\.ts$/, '.test.ts');
  return (
    <details className="group rounded-lg border border-line bg-surface">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 rounded-lg px-4 py-3 hover:bg-surface-sunk group-open:rounded-b-none [&::-webkit-details-marker]:hidden">
        <span className="text-sm font-semibold">Proof</span>
        <span className="font-mono text-xs text-ink-muted">{testFile}</span>
        <span className="ml-auto flex flex-wrap items-center gap-2 font-mono text-xs">
          <span className="flex items-center gap-1 rounded-sm bg-remove-soft px-2 py-0.5 text-remove">
            <Icon name="x" className="size-3" /> Fails on the PR
          </span>
          <span className="flex items-center gap-1 rounded-sm bg-add-soft px-2 py-0.5 text-add">
            <Icon name="check" className="size-3" /> Passes on the fix
          </span>
          <Icon name="chevron" className="size-4 text-ink-muted transition group-open:rotate-180" />
        </span>
      </summary>
      <div className="border-t border-line">
        <pre className="overflow-x-auto px-4 py-3 font-mono text-[13px] leading-5">
          {puzzle.test.trimEnd().split('\n').map((l, i) => (
            <div key={i}>
              <Code text={l || ' '} />
            </div>
          ))}
        </pre>
        <pre className="overflow-x-auto rounded-b-lg bg-[#16181d] px-4 py-3 font-mono text-xs leading-5 text-[#eceef1]">
          <span className="text-[#ff6b6e]">FAIL</span> on the PR{'\n'}
          {puzzle.proof.failure}
          {'\n'}
          <span className="text-[#4cc77f]">PASS</span> on the fix
        </pre>
      </div>
    </details>
  );
}

function Result({ puzzle, kind, game, time }: { puzzle: Puzzle; kind: Kind; game: Game; time: number }) {
  const save = useSave();
  const streaks = savedStreaks(save, puzzle.date);
  const hit = game.tries.find(t => t.hit);
  const leads = game.leadsUsed ? `${game.leadsUsed} lead${game.leadsUsed === 1 ? '' : 's'}, +${leadCostMs(game.leadsUsed) / 1000}s` : 'no leads';
  const cells: [string, string][] = [['charge', hit ? `${REASON_LABELS[hit.reason].toLowerCase()} ${hit.reasonRight ? '✓' : '✗'}` : '-']];
  if (kind === 'daily') cells.push(['daily streak', String(streaks.daily)], ['win streak', String(streaks.win)]);
  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">Your result</span>
        <span className="flex items-center gap-2">
          <span className="font-mono text-xs text-ink-muted">{leads}</span>
          <TimerPill ms={time} tone={game.status === 'solved' ? 'add' : 'ink'} />
        </span>
      </div>
      <p className="mt-2 flex items-center gap-2 font-mono text-xs">
        <TrySquares tries={game.tries} size="md" /> {game.status === 'solved' ? `solved in ${game.tries.length}` : 'missed'}
      </p>
      <dl className="mt-3 flex gap-6 whitespace-nowrap border-t border-line pt-3">
        {cells.map(([label, value]) => (
          <div key={label}>
            <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">{label}</dt>
            <dd className="font-mono">{value}</dd>
          </div>
        ))}
      </dl>
      {kind === 'replay' && <p className="mt-2 text-xs text-ink-muted">Replays never touch your streak.</p>}
    </section>
  );
}

function ShareButton({ text, event }: { text: string; event: Event }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      track(event);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Button tone="primary" className="w-full" onClick={copy}>
      {copied ? 'Copied' : 'Share'}
    </Button>
  );
}

function PercentileRow({ date, solved }: { date: string; solved: boolean }) {
  const result = use(fetchPercentile(date));
  return (
    <div className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3 text-sm">
      <span className="font-semibold">{percentileText(result, solved)}</span>
      <Link href="/leaderboard" className="text-ink-muted hover:text-ink">
        See leaderboard
      </Link>
    </div>
  );
}

function NextCase() {
  const now = useNow();
  return (
    <div className="flex items-center justify-between gap-2 pt-2 text-sm text-ink-muted">
      <span>
        Next case in <span className="font-mono font-semibold text-ink">{now ? countdown(msUntilNextCase(now)) : '--:--:--'}</span>
      </span>
      <ButtonLink href="/archive">Open the archive</ButtonLink>
    </div>
  );
}
