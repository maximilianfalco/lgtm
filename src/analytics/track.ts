import posthog from 'posthog-js';
import type { Event } from './events';

/** Sends events once PostHog is running. Without a key (local dev) it does nothing. */
export function track(...events: Event[]) {
  if (!posthog.__loaded) return;
  for (const [name, props] of events) posthog.capture(name, props);
}
