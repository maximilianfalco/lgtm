import { openai } from '@ai-sdk/openai';
import { log } from '../../src/log/log';
import { puzzleStore, type PuzzleStore } from '../../src/puzzle/store';
import { aiDrafter, DEFAULT_MODEL } from './drafter';
import type { TestRunner } from '../proof/prove';
import { makePuzzle, type Drafter, type Recent } from './make';
import { puzzleMeta } from './meta';

// The 14 cases nearest the date, before or after, so a backfilled day avoids its neighbours too.
const RECENT = 14;

function openaiDrafter(model: string): Drafter {
  if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not set. Add it to .env or .env.local.');
  return aiDrafter(openai(model));
}

/** Drafts a proven puzzle for `date` and saves it in the store. Throws when no draft passes. */
export async function makeAndSave(
  date: string,
  {
    model = process.env.LGTM_MODEL ?? DEFAULT_MODEL,
    replace = false,
    store = puzzleStore(),
    drafter,
    run,
    signal,
  }: { model?: string; replace?: boolean; store?: PuzzleStore; drafter?: Drafter; run?: TestRunner; signal?: AbortSignal } = {},
) {
  const puzzles = await store.all();
  const meta = puzzleMeta(puzzles, date, { replace });
  const away = (p: { date: string }) => Math.abs(Date.parse(p.date) - Date.parse(date));
  const recent: Recent[] = [...puzzles]
    .sort((a, b) => away(a) - away(b))
    .slice(0, RECENT)
    .map(p => ({ title: p.title, bug: p.after?.split('\n')[(p.answer?.line ?? 0) - 1]?.trim() }));
  log.info({ date, number: meta.number, model, replace }, 'drafting puzzle');
  const puzzle = await makePuzzle(meta, drafter ?? openaiDrafter(model), { recent, run, signal });
  await store.save(puzzle, { replace });
  log.info({ date, title: puzzle.title, difficulty: puzzle.difficulty }, `saved it. Read it: npm run lgtm-dev -- puzzle ${date}`);
  return puzzle;
}
