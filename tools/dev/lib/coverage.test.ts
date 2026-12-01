import { describe, expect, test } from 'vitest';
import { puzzleCoverage } from './coverage';

describe('puzzleCoverage', () => {
  test('lists today and the next days, each with its difficulty and whether a puzzle exists', () => {
    const rows = puzzleCoverage({ today: '2026-11-30', days: 3, dates: new Set(['2026-12-01']) });
    expect(rows).toStrictEqual([
      { date: '2026-11-30', difficulty: 'easy', ready: false },
      { date: '2026-12-01', difficulty: 'easy', ready: true },
      { date: '2026-12-02', difficulty: 'medium', ready: false },
    ]);
  });

  test('crosses a month end in UTC', () => {
    const rows = puzzleCoverage({ today: '2026-12-31', days: 2, dates: new Set() });
    expect(rows.map(row => row.date)).toStrictEqual(['2026-12-31', '2027-01-01']);
  });
});
