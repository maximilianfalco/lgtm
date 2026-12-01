import { bad, dim, formatTable, ok } from './print';

export const FEATURE_STATUSES = ['planned', 'building', 'built', 'cut'] as const;
export type FeatureStatus = (typeof FEATURE_STATUSES)[number];
export type FeatureRow = { section: string; feature: string; status: FeatureStatus; code: string[] };

const isStatus = (value: string): value is FeatureStatus => (FEATURE_STATUSES as readonly string[]).includes(value);

/** Reads every feature row out of the map. A row is a table line whose Status cell (the 5th) is a known status. */
export function parseFeatureMap(markdown: string): FeatureRow[] {
  let section = '';
  return markdown.split('\n').flatMap(line => {
    if (line.startsWith('## ')) section = line.slice(3).trim();
    if (!line.startsWith('|')) return [];
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim());
    const [feature, , , code = '', status] = cells;
    if (!feature || !status || !isStatus(status)) return [];
    return [{ section, feature, status, code: Array.from(code.matchAll(/`([^`]+)`/g), m => m[1]) }];
  });
}

/** Rows marked built or building whose code paths are not on disk. */
export const findDrift = (rows: FeatureRow[], exists: (path: string) => boolean) =>
  rows
    .filter(row => row.status === 'built' || row.status === 'building')
    .map(row => ({ feature: row.feature, missing: row.code.filter(path => !exists(path)) }))
    .filter(drift => drift.missing.length > 0);

/** Counts rows by status and lists drift. With `check`, drift or an empty map is exit code 1. */
export function featureMapReport({ check, exists, markdown }: { check: boolean; exists: (path: string) => boolean; markdown: string }) {
  const rows = parseFeatureMap(markdown);
  const counts = Object.fromEntries(FEATURE_STATUSES.map(s => [s, rows.filter(r => r.status === s).length])) as Record<FeatureStatus, number>;
  const summary = formatTable(['status', 'features'], FEATURE_STATUSES.map(s => [s, String(counts[s])]));
  if (!rows.length) return { code: check ? 1 : 0, counts, report: `${summary}\n\n${bad('no feature rows found, is the table broken?')}` };

  const drift = findDrift(rows, exists);
  if (!drift.length) return { code: 0, counts, report: `${summary}\n\n${ok('feature map matches the code')} ${dim(`(${rows.length} rows)`)}` };
  const lines = drift.map(d => `  ${d.feature}: ${d.missing.join(', ')}`);
  return {
    code: check ? 1 : 0,
    counts,
    report: [summary, '', bad(`${drift.length} rows point at code that does not exist`), ...lines].join('\n'),
  };
}
