'use client';

import { useSyncExternalStore } from 'react';
import { SAVE_KEY, emptySave, loadSave, writeSave, type Save } from './save';

const listeners = new Set<() => void>();
const SERVER_SAVE = emptySave();
// Kept in memory too, so the game still works when the browser blocks storage.
let current: Save | undefined;
// The stored text `current` was read from, so a read only parses again when another tab wrote.
let seen: string | null = null;

const noStorage = { getItem: () => null, setItem: () => {} };
function storage() {
  try {
    return window.localStorage;
  } catch {
    return noStorage;
  }
}

function stored(): string | null {
  try {
    return storage().getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

// Reads storage every time, since another tab can write before its storage event lands here. Same text, same object.
function getSnapshot(): Save {
  const raw = stored();
  if (current && raw === seen) return current;
  seen = raw;
  return (current = loadSave(storage()));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SAVE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export const currentSave = getSnapshot;
export const subscribeSave = subscribe;

export function updateSave(change: (save: Save) => Save) {
  current = change(getSnapshot());
  const text = JSON.stringify(current);
  writeSave(storage(), current);
  // Only our own text vouches for `current`. Anything else (another tab, a failed write) is read again next time.
  if (stored() === text) seen = text;
  listeners.forEach(listener => listener());
}

export const useSave = () => useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SAVE);
