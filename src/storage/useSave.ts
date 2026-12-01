'use client';

import { useSyncExternalStore } from 'react';
import { SAVE_KEY, emptySave, loadSave, writeSave, type Save } from './save';

const listeners = new Set<() => void>();
const SERVER_SAVE = emptySave();
// Kept in memory too, so the game still works when the browser blocks storage.
let current: Save | undefined;

const noStorage = { getItem: () => null, setItem: () => {} };
function storage() {
  try {
    return window.localStorage;
  } catch {
    return noStorage;
  }
}

const getSnapshot = () => (current ??= loadSave(storage()));

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== SAVE_KEY) return;
    current = loadSave(storage());
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export const currentSave = getSnapshot;

export function updateSave(change: (save: Save) => Save) {
  current = change(getSnapshot());
  writeSave(storage(), current);
  listeners.forEach(listener => listener());
}

export const useSave = () => useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SAVE);
