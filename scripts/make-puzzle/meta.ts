import type { LanguageId } from '../../src/languages';

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** The case number and date for a new puzzle. Numbers follow the calendar, so case #N is always the same day. `replace` keeps an existing day's number. */
export function puzzleMeta(puzzles: { date: string; number: number }[], date: string, { replace = false } = {}) {
  const language: LanguageId = 'typescript';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new Error(`date must be YYYY-MM-DD, got ${date}`);
  const existing = puzzles.find(p => p.date === date);
  if (existing && !replace) throw new Error(`a puzzle for ${date} already exists`);
  if (existing) return { number: existing.number, date, language };
  const nearest = [...puzzles].sort((a, b) => Math.abs(daysBetween(a.date, date)) - Math.abs(daysBetween(b.date, date)))[0];
  return { number: nearest ? nearest.number + daysBetween(nearest.date, date) : 1, date, language };
}
