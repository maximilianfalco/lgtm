'use client';

import { accuseEvents, caseProps } from '@/analytics/events';
import { track } from '@/analytics/track';
import { useState } from 'react';
import {
  LEAD_COSTS_MS,
  MAX_LEADS,
  MAX_TRIES,
  REASONS,
  elapsedMs,
  formatTime,
  guess,
  leadCostMs,
  newGame,
  openCase,
  takeLead,
  type Game,
  type Reason,
} from '@/game/game';
import { recordStats } from '@/game/record';
import { LANGUAGES } from '@/languages';
import { openRound, reportResult } from '@/leaderboard/client';
import { diffRows, prFiles, spot, type DiffRow, type Puzzle } from '@/puzzle/puzzle';
import { recordGame, updateSettings } from '@/storage/save';
import { updateSave, useSave } from '@/storage/useSave';
import { Button, Eyebrow, Stamp, TrySquares } from './bits';
import { DiffCard, DiffView, type RowExtras } from './DiffView';
import { useIsDesktop, useNow } from './hooks';
import { Icon } from './icons';
import { REASON_HINTS, REASON_LABELS } from './labels';
import { Reveal } from './Reveal';
import { RichText } from './RichText';

export type Kind = 'daily' | 'replay';

export function CaseView({ puzzle, kind }: { puzzle: Puzzle; kind: Kind }) {
  const save = useSave();
  const game = (kind === 'daily' ? save.daily : save.replays)[puzzle.date]?.[puzzle.language] ?? newGame();
  const setGame = (next: Game) => updateSave(s => recordGame(s, { date: puzzle.date, language: puzzle.language, kind }, next));

  const open = () => {
    setGame(openCase(game, Date.now()));
    track(['case_opened', caseProps(puzzle, kind)]);
    if (kind === 'daily') void openRound(puzzle.date);
  };

  if (game.status === 'unopened') {
    const best = recordStats(save, puzzle.date).bestMs;
    return <ClosedCase puzzle={puzzle} kind={kind} bestMs={best} onOpen={open} />;
  }
  if (game.status === 'playing') return <Play puzzle={puzzle} kind={kind} game={game} setGame={setGame} />;
  return <Reveal puzzle={puzzle} kind={kind} game={game} />;
}

export function TimerPill({ ms, tone = 'ink' }: { ms: number; tone?: 'ink' | 'add' }) {
  const color = tone === 'add' ? 'border-add bg-add-soft text-add' : 'border-line bg-surface';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-sm font-bold ${color}`}>
      <Icon name="clock" className="size-3.5" />
      {formatTime(ms)}
    </span>
  );
}

const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`)
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .replace(',', '');

function ClosedCase({ puzzle, kind, bestMs, onOpen }: { puzzle: Puzzle; kind: Kind; bestMs?: number; onOpen: () => void }) {
  const files = prFiles(puzzle);
  const rows = files.flatMap(f => diffRows(f.before, f.after));
  const added = rows.filter(r => r.kind === 'add').length;
  return (
    <main className="mx-auto w-full max-w-[960px] px-4 py-5">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <Eyebrow>
            Case file #{puzzle.number} · {LANGUAGES[puzzle.language].label} · sealed
          </Eyebrow>
          <h1 className="mt-1 text-xl font-bold tracking-tight md:text-2xl">{puzzle.title}</h1>
          <p className="mt-1 text-sm text-ink-muted">The brief and the diff are inside.</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <span className="text-ink-faint">
            <TimerPill ms={0} />
          </span>
          <span className="flex items-center gap-2 font-mono text-xs text-ink-muted max-md:hidden">
            <TrySquares tries={[]} /> {MAX_TRIES} accusations
          </span>
        </div>
      </div>
      <section className="relative overflow-hidden rounded-lg border border-line bg-surface">
        <header className="flex justify-between border-b border-line bg-surface-sunk px-4 py-2.5 font-mono text-[13px]">
          <span>
            {files.length} file{files.length === 1 ? '' : 's'} · {added} changed lines
          </span>
          <span className="font-sans text-sm text-ink-muted max-md:hidden">Hidden until you open the case.</span>
        </header>
        <div aria-hidden className="space-y-2 px-6 py-6 blur-[3px]">
          {rows.map((row, i) => (
            <div
              key={i}
              className={`h-2.5 rounded-sm ${row.kind === 'add' ? 'bg-add-soft' : row.kind === 'del' ? 'bg-remove-soft' : 'bg-surface-sunk'}`}
              style={{ width: `${Math.min(90, 4 + row.text.length * 0.9)}%` }}
            />
          ))}
        </div>
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <div className="w-full max-w-[480px] rounded-lg border border-ink bg-surface p-6 shadow-[0_4px_0_var(--color-ink)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Eyebrow>{longDate(puzzle.date)}</Eyebrow>
                <h2 className="mt-1 text-xl font-bold">{kind === 'daily' ? "Today's case is ready." : `Case #${puzzle.number} is ready.`}</h2>
              </div>
              <Stamp text="Sealed" tone="ink" small />
            </div>
            <p className="mt-4 text-ink-muted">
              One pull request. One line a good reviewer would flag. The clock starts when you open it
              {kind === 'daily' ? ', and the fastest clean solve wins.' : '. Replays never touch your streak.'}
            </p>
            <dl className="my-4 grid grid-cols-3 gap-2 border-y border-line py-3">
              {[
                ['Language', LANGUAGES[puzzle.language].label],
                ['Difficulty', puzzle.difficulty],
                ['Your best', bestMs === undefined ? '-' : formatTime(bestMs)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">{label}</dt>
                  <dd className="font-mono">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex items-center gap-3">
              <Button tone="primary" autoFocus onClick={onOpen}>
                Open the case
              </Button>
              <span className="font-mono text-xs text-ink-faint max-md:hidden">or press enter</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

type PlayProps = { puzzle: Puzzle; kind: Kind; game: Game; setGame: (game: Game) => void };
type Spot = { file?: string; line: number };
const isAt = (s: Spot | null | undefined, file: string | undefined, line: number) => !!s && s.file === file && s.line === line;

function Play({ puzzle, kind, game, setGame }: PlayProps) {
  const [picked, setPicked] = useState<Spot | null>(null);
  const [reason, setReason] = useState<Reason | null>(null);
  const now = useNow();
  const desktop = useIsDesktop();
  const { settings } = useSave();
  const layout = desktop ? settings.layout : 'inline';
  const files = prFiles(puzzle);
  // In a multi-file PR every label names its file, so the label never gives away which file holds the bug.
  const label = (file: string | undefined, line: number) => spot(files.length > 1 ? (file ?? puzzle.file) : undefined, line);
  const lastTry = game.tries.at(-1);
  const wrongShown = picked === null && lastTry && !lastTry.hit ? lastTry : undefined;

  const pick = (file: string | undefined, newNo: number) => {
    setPicked(isAt(picked, file, newNo) ? null : { ...(file && { file }), line: newNo });
    setReason(null);
  };
  const accuse = () => {
    if (!picked || !reason) return;
    const next = guess(game, puzzle.answer, { ...picked, reason }, Date.now());
    if (kind === 'daily' && next.status !== 'playing') reportResult(puzzle.date, next);
    track(...accuseEvents(puzzle, kind, game, next));
    setGame(next);
    setPicked(null);
    setReason(null);
  };

  const picker = picked && (
    <ChargePicker
      label={label(picked.file, picked.line)}
      reason={reason}
      setReason={setReason}
      onAccuse={accuse}
      onClose={() => setPicked(null)}
      floating={layout === 'inline'}
    />
  );

  // `file` is undefined for the main file, the same as in a guess.
  const extras =
    (file: string | undefined) =>
    (row: DiffRow): RowExtras => {
      if (row.kind === 'del') return {};
      if (game.tries.some(t => isAt(t, file, row.newNo)))
        return { mark: 'wrong', overlay: isAt(wrongShown, file, row.newNo) && <WrongPopover label={label(file, row.newNo)} /> };
      const here = isAt(picked, file, row.newNo);
      return { mark: here ? 'selected' : undefined, onClick: () => pick(file, row.newNo), overlay: here && layout === 'inline' && picker };
    };

  const triesLeft = MAX_TRIES - game.tries.length;
  const leadsLeft = MAX_LEADS - game.leadsUsed;
  const status = (
    <>
      <div className="flex items-center gap-2">
        {game.leadsUsed > 0 && <span className="font-mono text-sm font-bold text-remove">+{leadCostMs(game.leadsUsed) / 1000}s</span>}
        <TimerPill ms={elapsedMs(game, now || game.openedAt || 0)} />
      </div>
      <span className="flex items-center gap-2 font-mono text-xs text-ink-muted">
        <TrySquares tries={game.tries} /> {triesLeft} accusation{triesLeft === 1 ? '' : 's'} left
      </span>
      <span className="flex items-center gap-3">
        <span className="font-mono text-xs text-ink-muted">{leadsLeft ? `${leadsLeft} lead${leadsLeft === 1 ? '' : 's'} left` : `${MAX_LEADS} leads used, +${leadCostMs(MAX_LEADS) / 1000}s`}</span>
        <Button
          disabled={!leadsLeft}
          onClick={() => {
            setGame(takeLead(game));
            track(['lead_taken', { ...caseProps(puzzle, kind), lead: game.leadsUsed + 1 }]);
          }}
        >
          {leadsLeft ? `Get a lead (+${LEAD_COSTS_MS[game.leadsUsed] / 1000}s)` : 'No more leads'}
        </Button>
      </span>
    </>
  );
  const leads = game.leadsUsed > 0 && (
    <div className="space-y-2">
      {puzzle.leads.slice(0, game.leadsUsed).map((lead, i) => (
        <p key={i} className="rounded-md bg-accent-soft px-3 py-2 text-sm">
          <span className="mr-2 font-mono text-xs font-bold">LEAD {i + 1}</span>
          {lead}
        </p>
      ))}
    </div>
  );
  const note = wrongShown ? 'The culprit is still out there. Tap another line.' : 'One line is the culprit. Tap the line a good reviewer would flag.';
  const diff = (
    <div className="min-w-0 space-y-4">
      {files.map((f, i) => {
        const rows = diffRows(f.before, f.after);
        return (
          <DiffCard key={f.file} file={f.file} rows={rows} note={i === 0 && note}>
            <DiffView rows={rows} extras={extras(f.main ? undefined : f.file)} />
          </DiffCard>
        );
      })}
    </div>
  );
  const brief = (
    <>
      <Eyebrow>
        Case file #{puzzle.number} · {LANGUAGES[puzzle.language].label}
      </Eyebrow>
      <h1 className="mt-1 text-xl font-bold tracking-tight md:text-2xl">{puzzle.title}</h1>
      <RichText text={puzzle.description} className="mt-1 text-sm text-ink-muted" />
    </>
  );

  if (layout === 'panel') {
    return (
      <main className="mx-auto grid w-full max-w-[1200px] grid-cols-[1fr_360px] items-start gap-6 px-6 py-4">
        {diff}
        <aside className="sticky top-[72px] space-y-4 rounded-lg border border-line bg-surface p-4">
          <div className="flex justify-end">
            <LayoutToggle />
          </div>
          <div className="[&_h1]:text-lg">{brief}</div>
          {leads}
          <div className="flex flex-col gap-3 border-t border-line pt-3">{status}</div>
          <div className="border-t border-line pt-3">
            {picker || <p className="text-sm text-ink-muted">Tap a line in the diff to accuse it.</p>}
          </div>
        </aside>
      </main>
    );
  }
  return (
    <main className="mx-auto w-full max-w-[960px] px-4 py-4 pb-72 md:pb-24">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[600px] space-y-3">
          <div>{brief}</div>
          {leads}
        </div>
        <div className="flex flex-col gap-2 md:items-end">
          {desktop && <LayoutToggle />}
          {status}
        </div>
      </div>
      {diff}
    </main>
  );
}

function LayoutToggle() {
  const { layout } = useSave().settings;
  const option = (value: 'inline' | 'panel', icon: 'inline' | 'panel', label: string) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={layout === value}
      onClick={() => updateSave(s => updateSettings(s, { layout: value }))}
      className={`rounded-sm p-1.5 ${layout === value ? 'bg-accent text-accent-ink hover:shadow-[0_2px_0_var(--color-ink)]' : 'text-ink-muted hover:text-ink'}`}
    >
      <Icon name={icon} />
    </button>
  );
  return (
    <span className="flex items-center gap-2">
      <span className="font-mono text-xs text-ink-muted">layout</span>
      <span className="flex rounded-md border border-line bg-surface p-0.5">
        {option('inline', 'inline', 'Picker on the line')}
        {option('panel', 'panel', 'Side panel')}
      </span>
    </span>
  );
}

type PickerProps = {
  label: string;
  reason: Reason | null;
  setReason: (reason: Reason) => void;
  onAccuse: () => void;
  onClose: () => void;
  floating: boolean;
};

function ChargePicker({ label, reason, setReason, onAccuse, onClose, floating }: PickerProps) {
  // The button stays tappable without a charge, so a tap says what is missing instead of doing nothing.
  const [needsCharge, setNeedsCharge] = useState(false);
  const where = floating
    ? 'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:rounded-b-none md:absolute md:right-4 md:top-full md:mt-1 md:w-[330px] z-20 rounded-lg border border-ink bg-surface p-4 shadow-[0_4px_0_var(--color-ink)] font-sans'
    : 'font-sans';
  return (
    <div
      className={where}
      onClick={e => e.stopPropagation()}
      onKeyDown={e => {
        e.stopPropagation();
        const r = REASONS[Number(e.key) - 1];
        if (r) setReason(r);
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="font-semibold">What&apos;s the charge?</p>
        <span className="rounded-sm border border-ink bg-accent-soft px-2 py-0.5 font-mono text-xs">exhibit A · {label}</span>
      </div>
      <div className={`grid gap-2 ${floating ? 'max-md:grid-cols-2' : ''}`}>
        {REASONS.map((r, i) => (
          <button
            key={r}
            type="button"
            autoFocus={i === 0}
            onClick={() => setReason(r)}
            className={`flex items-center gap-3 rounded-md border px-3 py-2 text-left text-sm ${r === reason ? 'border-ink bg-accent-soft shadow-[0_2px_0_var(--color-ink)]' : 'border-line hover:border-ink-faint'}`}
          >
            <span className={`flex size-6 shrink-0 items-center justify-center rounded-sm border font-mono text-xs ${r === reason ? 'border-ink bg-accent text-accent-ink' : 'border-line bg-surface-sunk'}`}>
              {i + 1}
            </span>
            <span>
              <span className="block font-semibold">{REASON_LABELS[r]}</span>
              {!floating && <span className="block text-xs text-ink-muted">{REASON_HINTS[r]}</span>}
            </span>
          </button>
        ))}
      </div>
      <Button tone={reason ? 'primary' : 'secondary'} className="mt-3 w-full" onClick={() => (reason ? onAccuse() : setNeedsCharge(true))}>
        Accuse {label}
      </Button>
      {needsCharge && !reason && (
        <p role="alert" className="mt-2 text-center text-sm font-semibold text-remove">
          Pick a charge first.
        </p>
      )}
    </div>
  );
}

function WrongPopover({ label }: { label: string }) {
  return (
    <div className="absolute right-4 top-full z-10 mt-1 w-[300px] rounded-lg border border-remove bg-surface p-3 font-sans shadow-[0_4px_0_var(--color-remove)] max-md:left-4 max-md:w-auto">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">Wrong suspect.</p>
        <span className="rounded-sm bg-remove-soft px-2 py-0.5 font-mono text-xs text-remove">{label}</span>
      </div>
      <p className="mt-1 text-sm text-ink-muted">Nothing wrong on {label}.</p>
    </div>
  );
}
