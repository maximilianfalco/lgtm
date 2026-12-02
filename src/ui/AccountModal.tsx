'use client';

import { useState, type FormEvent } from 'react';
import { enter, leave, loggingOut, useAccount } from '@/account/client';
import { Button } from './bits';
import { Modal } from './Modal';

type Mode = 'login' | 'signup';

const inputClass =
  'w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-sm hover:border-ink-faint focus:border-ink focus:outline-2 focus:outline-offset-2 focus:outline-ink';

export function AccountModal({ onClose }: { onClose: () => void }) {
  const account = useAccount();
  // One guard for every way to close (Escape, the X, a late login finishing), since a move made during a logout would be cleared.
  const close = () => !loggingOut() && onClose();
  return account.status === 'in' ? <AccountPanel username={account.username} onClose={close} /> : <EnterForm onClose={close} />;
}

function AccountPanel({ username, onClose }: { username: string; onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const logOut = async () => {
    setBusy(true);
    setError(await leave());
    setBusy(false);
  };
  return (
    <Modal title="Your account" onClose={onClose}>
      <p>
        Logged in as <span className="font-mono font-semibold">{username}</span>.
      </p>
      <p className="mt-2 text-sm text-ink-muted">
        Your streaks and history sync across your devices, and your daily times show on the leaderboard under this name.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <Button onClick={() => void logOut()} disabled={busy}>
          {busy ? 'Logging out…' : 'Log out'}
        </Button>
        <p className="text-sm text-ink-muted">Logging out clears this device. Your progress stays in the account.</p>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-remove">
          {error}
        </p>
      )}
    </Modal>
  );
}

function EnterForm({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const failed = await enter(mode, username, password);
    setBusy(false);
    if (failed) setError(failed);
    else onClose();
  };

  const tab = (value: Mode, label: string) => (
    <Button
      tone={mode === value ? 'primary' : 'secondary'}
      className="px-3 py-1.5 font-normal"
      aria-pressed={mode === value}
      onClick={() => {
        setMode(value);
        setError(null);
      }}
    >
      {label}
    </Button>
  );

  return (
    <Modal title={mode === 'login' ? 'Log in' : 'Sign up'} onClose={onClose}>
      <div className="mb-4 flex gap-2">
        {tab('login', 'Log in')}
        {tab('signup', 'Sign up')}
      </div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Username
          <input
            className={inputClass}
            value={username}
            onChange={e => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            minLength={3}
            maxLength={20}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Password
          <input
            className={inputClass}
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
            minLength={8}
            maxLength={200}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm font-semibold text-remove">
            {error}
          </p>
        )}
        <Button type="submit" tone="primary" disabled={busy} className="mt-1">
          {busy ? 'One moment…' : mode === 'login' ? 'Log in' : 'Create account'}
        </Button>
      </form>
      <p className="mt-4 text-sm text-ink-muted">
        {mode === 'signup' ? "Your progress on this device moves into the new account. " : ''}
        No email needed, so there is no password reset. Keep your password somewhere safe.
      </p>
    </Modal>
  );
}
