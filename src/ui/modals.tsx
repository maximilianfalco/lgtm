'use client';

import { LEAD_COSTS_MS, MAX_LEADS, MAX_TRIES, formatTime } from '@/game/game';
import { msUntilNextCase, recordStats } from '@/game/record';
import type { DiffRow } from '@/puzzle/puzzle';
import { todayUtc } from '@/puzzle/today';
import { useState } from 'react';
import { updateSettings, type Settings } from '@/storage/save';
import { skipLandingCookie, skipsLanding } from '@/storage/skipLanding';
import { updateSave, useSave } from '@/storage/useSave';
import { Button } from './bits';
import { Modal } from './Modal';
import { DiffView } from './DiffView';
import { useNow } from './hooks';

const SAMPLE_ROWS: DiffRow[] = [
  { kind: 'add', newNo: 8, text: '  const cache = requestCache(req);' },
  { kind: 'add', newNo: 9, text: '  const key = `permissions:${req.orgId}`;' },
];

export function HowToPlay({ onClose }: { onClose: () => void }) {
  const steps: [string, string, boolean?][] = [
    ['Open the case', 'One small pull request a day, the same for everyone. Opening it starts the clock.'],
    ['Accuse a line, name the charge', `You get ${MAX_TRIES} accusations. The right line solves the case. The right charge is a bonus.`, true],
    ['Stuck? Get a lead', `Each case has ${MAX_LEADS}. The first adds ${LEAD_COSTS_MS[0] / 1000} seconds to your time, the second adds ${LEAD_COSTS_MS[1] / 1000}.`],
    [
      'See the proof',
      `After the case you get the reviewer's comment, the fix, and a test that fails on the PR. Your time is compared with everyone's: "Faster than 82% of today's solvers".`,
    ],
  ];
  return (
    <Modal eyebrow="How to play" title="Find the line a good reviewer would flag." onClose={onClose}>
      <ol className="space-y-4 border-y border-line py-4">
        {steps.map(([title, text, sample], i) => (
          <li key={title} className="flex gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-sm border border-ink bg-accent font-mono text-xs font-bold text-accent-ink shadow-[0_2px_0_var(--color-ink)]">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{title}</p>
              <p className="text-sm text-ink-muted">{text}</p>
              {sample && (
                <div className="mt-2 overflow-hidden rounded-md border border-line">
                  <DiffView rows={SAMPLE_ROWS} extras={row => ({ mark: row.kind === 'add' && row.newNo === 9 ? 'selected' : undefined })} />
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex items-center justify-between gap-4 max-md:flex-col max-md:items-stretch">
        <p className="text-sm text-ink-muted">
          Two streaks: <b className="font-semibold text-ink">daily</b> (you tried today&apos;s case) and <b className="font-semibold text-ink">win</b> (you solved it). Most cases are
          easy, and about one in four is hard.
        </p>
        <Button tone="primary" className="shrink-0" onClick={onClose}>
          Got it
        </Button>
      </div>
    </Modal>
  );
}

export function StatsModal({ onClose }: { onClose: () => void }) {
  const save = useSave();
  const now = useNow();
  const stats = recordStats(save, todayUtc());
  const time = (ms?: number) => (ms === undefined ? '-' : formatTime(ms));
  const tiles = [
    [String(stats.streaks.daily), `daily streak, best ${stats.streaks.bestDaily}`],
    [String(stats.streaks.win), `win streak, best ${stats.streaks.bestWin}`],
    [`${Math.round(stats.solveRate * 100)}%`, 'cases solved'],
    [time(stats.bestMs), 'best time'],
    [time(stats.averageMs), 'average time'],
    [time(stats.todayMs), 'today'],
  ];
  const rows = [
    ['1st', stats.triesNeeded[1]],
    ['2nd', stats.triesNeeded[2]],
    ['3rd', stats.triesNeeded[3]],
    ['missed', stats.triesNeeded.missed],
  ] as const;
  const top = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <Modal eyebrow={`TypeScript · ${stats.cases} cases · ${stats.leadsUsed} leads used`} title="Your record" onClose={onClose}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {tiles.map(([value, label]) => (
          <div key={label} className="rounded-md border border-line p-3">
            <p className="font-mono text-2xl font-bold">{value}</p>
            <p className="text-sm text-ink-muted">{label}</p>
          </div>
        ))}
      </div>
      <p className="mb-2 mt-6 text-sm font-semibold">Accusations needed</p>
      <div className="space-y-2 font-mono text-sm">
        {rows.map(([label, count]) => (
          <div key={label} className="flex items-center gap-3">
            <span className="w-14 text-ink-muted">{label}</span>
            <span
              className={`flex h-6 min-w-6 items-center justify-end rounded-sm px-2 ${label === 'missed' ? 'bg-remove-soft text-remove' : 'bg-surface-sunk'}`}
              style={{ width: `${(count / top) * 100}%` }}
            >
              {count}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap justify-between gap-2 border-t border-line pt-4 text-sm text-ink-muted">
        <span>Kept in this browser. No account needed.</span>
        <span>
          Next case in <span className="font-mono font-semibold text-ink">{now ? countdown(msUntilNextCase(now)) : '--:--:--'}</span>
        </span>
      </div>
    </Modal>
  );
}

export const countdown = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
};

function Choice<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-2">
      {options.map(([option, label]) => (
        <Button key={option} tone={option === value ? 'primary' : 'secondary'} className="px-3 py-1.5 font-normal" onClick={() => onChange(option)}>
          {label}
        </Button>
      ))}
    </div>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-10 rounded-full border border-ink-faint transition hover:border-ink ${on ? 'bg-accent' : 'bg-surface-sunk'}`}
    >
      <span className={`absolute top-0.5 size-[18px] rounded-full border border-ink-faint bg-surface transition-all ${on ? 'left-[19px]' : 'left-0.5'}`} />
    </button>
  );
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { settings } = useSave();
  const set = (change: Partial<Settings>) => updateSave(s => updateSettings(s, change));
  // The modal only renders after a click, so document is there on the first render.
  const [skipLanding, setSkip] = useState(() => skipsLanding(document.cookie));
  const setSkipLanding = (on: boolean) => {
    document.cookie = skipLandingCookie(on);
    setSkip(on);
  };
  const row = (title: string, text: string, control: React.ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-ink-muted">{text}</p>
      </div>
      {control}
    </div>
  );
  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="border-t border-line">
        {row(
          'Theme',
          'System follows your device.',
          <Choice value={settings.theme} options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]} onChange={theme => set({ theme })} />,
        )}
        {row(
          'Play layout',
          'Where the charge picker sits. Phones always use inline.',
          <Choice value={settings.layout} options={[['inline', 'Inline'], ['panel', 'Side panel']]} onChange={layout => set({ layout })} />,
        )}
        {row(
          'Reduce motion',
          'No stamp thud when a case closes.',
          <Switch label="Reduce motion" on={settings.reduceMotion} onChange={reduceMotion => set({ reduceMotion })} />,
        )}
        {row(
          'Skip the home page',
          "Opening lgtm goes straight to today's case.",
          <Switch label="Skip the home page" on={skipLanding} onChange={setSkipLanding} />,
        )}
      </div>
      <p className="pt-4 text-sm text-ink-muted">Your streak and stats are kept in this browser.</p>
    </Modal>
  );
}
