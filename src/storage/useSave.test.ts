import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { SAVE_KEY, emptySave, saveToken, updateSettings } from './save';

let stored: Map<string, string>;

beforeEach(() => {
  vi.resetModules();
  stored = new Map();
  vi.stubGlobal('window', {
    localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) },
    addEventListener: () => {},
    removeEventListener: () => {},
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('updateSave', () => {
  test("starts from what another tab stored, even before this tab heard about it", async () => {
    const { currentSave, updateSave } = await import('./useSave');
    currentSave();
    stored.set(SAVE_KEY, JSON.stringify(saveToken(emptySave(), '2026-12-02', 'other tab')));
    updateSave(save => updateSettings(save, { theme: 'dark' }));
    const saved = JSON.parse(stored.get(SAVE_KEY)!);
    expect(saved.ranked['2026-12-02']).toEqual({ token: 'other tab', sent: false });
    expect(saved.settings.theme).toBe('dark');
  });

  test('another tab\'s save is read right away, and the same save object comes back while nothing changed', async () => {
    const { currentSave } = await import('./useSave');
    const first = currentSave();
    expect(currentSave()).toBe(first);
    stored.set(SAVE_KEY, JSON.stringify({ ...emptySave(), owner: 'bob' }));
    expect(currentSave().owner).toBe('bob');
    expect(currentSave()).toBe(currentSave());
  });

  test('a write another tab makes right after ours is what comes back next', async () => {
    const { currentSave, updateSave } = await import('./useSave');
    currentSave();
    const bob = JSON.stringify({ ...emptySave(), owner: 'bob' });
    const write = stored.set.bind(stored);
    stored.set = (key: string, value: string) => write(key, value) && write(key, bob);
    updateSave(save => updateSettings(save, { theme: 'dark' }));
    expect(currentSave().owner).toBe('bob');
  });

  test('keeps working in memory when the browser blocks storage', async () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('blocked');
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    const { currentSave, updateSave } = await import('./useSave');
    updateSave(save => saveToken(save, '2026-12-02', 'here'));
    updateSave(save => updateSettings(save, { theme: 'dark' }));
    expect(currentSave().ranked['2026-12-02']).toEqual({ token: 'here', sent: false });
    expect(currentSave().settings.theme).toBe('dark');
  });
});
