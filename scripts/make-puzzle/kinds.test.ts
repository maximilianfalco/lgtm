import { describe, expect, test } from 'vitest';
import { KINDS } from './kinds';

describe('KINDS', () => {
  test.each(['easy', 'medium', 'hard'] as const)('%s has 100 different kinds of bug', difficulty => {
    expect(KINDS[difficulty]).toHaveLength(100);
    expect(new Set(KINDS[difficulty]).size).toBe(100);
  });
});
