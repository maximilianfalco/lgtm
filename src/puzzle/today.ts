/** Today's case date, in UTC. */
export const todayUtc = (now = new Date()): string => now.toISOString().slice(0, 10);

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
