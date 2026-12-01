import type { Reason } from '@/game/game';

export const REASON_LABELS: Record<Reason, string> = {
  bug: 'Bug',
  security: 'Security',
  perf: 'Perf',
  'breaks-other': 'Breaks a caller',
};

export const REASON_HINTS: Record<Reason, string> = {
  bug: 'Wrong result or a crash',
  security: 'Leaks data or lets someone in',
  perf: 'Slow or wasteful',
  'breaks-other': 'Something else stops working',
};
