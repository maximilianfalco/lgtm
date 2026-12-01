import { describe, expect, test } from 'vitest';
import { anonName, standings } from './standings';

describe('anonName', () => {
  test('gives the same animal for the same id', () => {
    const id = '7b0e6f1c-3a52-4f0e-9d8a-2c1b5e9f4a10';
    expect(anonName(id)).toBe(anonName(id));
    expect(anonName(id)).toMatch(/^Anonymous [A-Z][a-z]+$/);
  });

  test('spreads ids over many animals', () => {
    const names = new Set(Array.from({ length: 200 }, (_, i) => anonName(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)));
    expect(names.size).toBeGreaterThan(20);
  });
});

describe('standings', () => {
  const entries = {
    'id-slow': { timeMs: 90_000, tries: 2, solved: true, username: 'slowpoke' },
    'id-fast': { timeMs: 30_000, tries: 1, solved: true },
    'id-miss': { timeMs: 10_000, tries: 3, solved: false, username: 'misser' },
    'id-tie': { timeMs: 90_000, tries: 1, solved: true, username: 'tied' },
  };

  test('lists solvers fastest first, names anonymous ones, and leaves out misses', () => {
    expect(standings(entries, 'id-slow')).toEqual([
      { rank: 1, name: anonName('id-fast'), timeMs: 30_000, tries: 1, you: false },
      { rank: 2, name: 'tied', timeMs: 90_000, tries: 1, you: false },
      { rank: 2, name: 'slowpoke', timeMs: 90_000, tries: 2, you: true },
    ]);
  });

  test('nobody is you without a token', () => {
    expect(standings(entries).some(s => s.you)).toBe(false);
  });
});
