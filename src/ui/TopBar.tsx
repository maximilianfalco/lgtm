'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAccount } from '@/account/client';
import type { Difficulty } from '@/game/game';
import { savedStreaks, updateSettings } from '@/storage/save';
import { updateSave, useSave } from '@/storage/useSave';
import { REPO_URL } from '@/links';
import { AccountModal } from './AccountModal';
import { Logo } from './bits';
import { useHydrated } from './hooks';
import { Icon } from './icons';
import { HowToPlay, SettingsModal, StatsModal } from './modals';

export type TodayMeta = { number: number; date: string; difficulty: Difficulty };
type Open = 'how' | 'stats' | 'settings' | 'account' | null;

const BARS: Record<Difficulty, number> = { easy: 2, medium: 3, hard: 5 };
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });

const navItem = (active: boolean) =>
  `flex items-center gap-1.5 rounded-md px-1.5 py-2 text-sm text-ink-muted hover:text-ink md:px-2.5 ${active ? 'bg-surface-sunk text-ink' : ''}`;

export function TopBar({ today, active, autoHowTo }: { today: TodayMeta | null; active?: 'leaderboard' | 'archive'; autoHowTo?: boolean }) {
  const save = useSave();
  const account = useAccount();
  const hydrated = useHydrated();
  const [open, setOpen] = useState<Open>(null);
  const shown = open ?? (autoHowTo && hydrated && !save.settings.seenHowTo ? 'how' : null);
  const streak = today ? savedStreaks(save, today.date).daily : 0;

  const close = () => {
    if (shown === 'how') updateSave(s => updateSettings(s, { seenHowTo: true }));
    setOpen(null);
  };

  const button = (name: Exclude<Open, null>, icon: Parameters<typeof Icon>[0]['name'], label: string) => (
    <button type="button" className={navItem(shown === name)} onClick={() => setOpen(name)} aria-label={label}>
      <Icon name={icon} />
      <span className="max-lg:hidden">{label}</span>
    </button>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface px-3 md:gap-3 md:px-6">
        <Logo />
        {today && (
          <>
            <Link
              href="/case"
              aria-label={`Today's case, #${today.number}`}
              className="whitespace-nowrap rounded-sm border border-line bg-surface-sunk px-2 py-0.5 font-mono text-xs hover:border-ink-faint hover:text-ink"
            >
              case #{today.number}
            </Link>
            <span className="flex items-end gap-[2px] max-md:hidden" aria-label={`${today.difficulty} difficulty`}>
              {[0, 1, 2, 3, 4].map(i => (
                <span key={i} className={`w-[3px] rounded-[1px] ${i < BARS[today.difficulty] ? 'bg-ink' : 'bg-line'}`} style={{ height: 6 + i * 2 }} />
              ))}
            </span>
            <span className="font-mono text-xs text-ink-muted max-md:hidden">
              {weekday(today.date)} · {today.difficulty}
            </span>
          </>
        )}
        <nav className="ml-auto flex items-center gap-0.5">
          {today && (
            <span className="mr-1 flex items-center gap-1 font-mono text-sm font-semibold" title="Daily streak">
              <Icon name="flame" className="size-3.5" />
              {streak}
            </span>
          )}
          {button('how', 'help', 'How to play')}
          {button('stats', 'chart', 'Stats')}
          <Link href="/leaderboard" className={navItem(active === 'leaderboard')} aria-label="Leaderboard">
            <Icon name="trophy" />
            <span className="max-lg:hidden">Leaderboard</span>
          </Link>
          <Link href="/archive" className={navItem(active === 'archive')} aria-label="Archive">
            <Icon name="calendar" />
            <span className="max-lg:hidden">Archive</span>
          </Link>
          {button('settings', 'sliders', 'Settings')}
          {button('account', 'user', account.status === 'in' ? account.username : 'Log in')}
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={navItem(false)} aria-label="lgtm on GitHub (opens in a new tab)">
            <Icon name="github" />
          </a>
        </nav>
      </header>
      {shown === 'how' && <HowToPlay onClose={close} />}
      {shown === 'stats' && <StatsModal onClose={close} />}
      {shown === 'settings' && <SettingsModal onClose={close} />}
      {shown === 'account' && <AccountModal onClose={close} />}
    </>
  );
}
