'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { forgetDay } from '@/storage/save';
import { updateSave } from '@/storage/useSave';
import { Button } from './bits';

type State = { kind: 'idle' } | { kind: 'busy' } | { kind: 'done'; text: string } | { kind: 'failed'; text: string };

export function DevRegenerate({ date }: { date: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'idle' });

  const regenerate = async () => {
    setState({ kind: 'busy' });
    try {
      const res = await fetch('/api/dev/regenerate', { method: 'POST' });
      const body = await res.json();
      if (!res.ok) return setState({ kind: 'failed', text: body.error ?? `failed with ${res.status}` });
      updateSave(s => forgetDay(s, date));
      setState({ kind: 'done', text: `Case #${body.number}: ${body.title}` });
      router.refresh();
    } catch (error) {
      setState({ kind: 'failed', text: (error as Error).message });
    }
  };

  return (
    <aside className="fixed bottom-4 right-4 z-30 w-72 rounded-lg border border-dashed border-ink-faint bg-surface p-3 shadow-[0_3px_0_var(--color-line)]">
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">dev only</p>
      <Button className="mt-2 w-full" disabled={state.kind === 'busy'} onClick={regenerate}>
        {state.kind === 'busy' ? 'Drafting and proving...' : "Regenerate today's case"}
      </Button>
      <p role="status" className={`mt-2 text-xs ${state.kind === 'failed' ? 'text-remove' : 'text-ink-muted'}`}>
        {state.kind === 'busy' && 'One OpenAI call, up to 3 drafts. Can take a minute.'}
        {state.kind === 'done' && state.text}
        {state.kind === 'failed' && state.text}
        {state.kind === 'idle' && `Replaces puzzles/${date}.json and resets your game for it.`}
      </p>
    </aside>
  );
}
