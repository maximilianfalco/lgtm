'use client';

import { useSyncExternalStore } from 'react';

const tick = (onChange: () => void) => {
  const id = setInterval(onChange, 250);
  return () => clearInterval(id);
};
const still = () => () => {};
const wholeSecond = () => Math.floor(Date.now() / 1000) * 1000;

/** Now in ms, updated each second while `running`. 0 on the server. */
export const useNow = (running = true) => useSyncExternalStore(running ? tick : still, wholeSecond, () => 0);

const DESKTOP = '(min-width: 768px)';
const onResize = (onChange: () => void) => {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

export const useIsDesktop = () => useSyncExternalStore(onResize, () => window.matchMedia(DESKTOP).matches, () => true);

/** False during the server render and hydration, true after. */
export const useHydrated = () => useSyncExternalStore(still, () => true, () => false);
