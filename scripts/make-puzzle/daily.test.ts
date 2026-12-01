import { describe, expect, test } from 'vitest';
import type { Puzzle } from '../../src/puzzle/puzzle';
import { MemoryPuzzles } from '../../src/puzzle/store';
import { ensureUpcoming } from './daily';

const on = (date: string) => ({ date, number: 1, title: 'A case' }) as Puzzle;

const maker = (failOn: string[] = []) => {
  const asked: string[] = [];
  const make = async (date: string) => {
    asked.push(date);
    if (failOn.includes(date)) throw new Error('model down');
  };
  return { make, asked };
};

describe('ensureUpcoming', () => {
  test('makes today and tomorrow when both are missing', async () => {
    const { make, asked } = maker();
    const result = await ensureUpcoming({ store: new MemoryPuzzles(), today: '2026-12-31', make });
    expect(asked).toEqual(['2026-12-31', '2027-01-01']);
    expect(result).toEqual({ made: ['2026-12-31', '2027-01-01'], failed: [] });
  });

  test('leaves a day that already has a case alone', async () => {
    const { make, asked } = maker();
    await ensureUpcoming({ store: new MemoryPuzzles([on('2026-12-01')]), today: '2026-12-01', make });
    expect(asked).toEqual(['2026-12-02']);
  });

  test('does nothing when both days are ready', async () => {
    const { make, asked } = maker();
    await ensureUpcoming({ store: new MemoryPuzzles([on('2026-12-01'), on('2026-12-02')]), today: '2026-12-01', make });
    expect(asked).toEqual([]);
  });

  test('a failed day does not stop the next one', async () => {
    const { make, asked } = maker(['2026-12-01']);
    const result = await ensureUpcoming({ store: new MemoryPuzzles(), today: '2026-12-01', make });
    expect(asked).toEqual(['2026-12-01', '2026-12-02']);
    expect(result).toEqual({ made: ['2026-12-02'], failed: [{ date: '2026-12-01', error: 'model down' }] });
  });

  test('a day another run made in the meantime is not a failure', async () => {
    const store = new MemoryPuzzles();
    const make = async (date: string) => {
      await store.save(on(date));
      throw new Error(`a puzzle for ${date} already exists`);
    };
    expect(await ensureUpcoming({ store, today: '2026-12-01', make })).toEqual({ made: [], failed: [] });
  });
});
