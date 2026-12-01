import { describe, expect, test } from 'vitest';
import { featureMapReport, findDrift, parseFeatureMap } from './featureMap';

const map = `# Map

## Pages

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| landing | \`GET /\` | shows the hero | \`src/app/page.tsx\`, \`src/ui/bits.tsx\` | built | \`npm run lgtm-dev pages\` |
| per-language boards | \`GET /leaderboard/py\` | one board per language | \`src/app/leaderboard/[lang]/page.tsx\` | planned | \`npm run lgtm-dev pages\` |

## API

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| open case | \`POST /api/cases/:date/open\` | starts the clock | \`src/app/api/cases/[date]/open/route.ts\` | building | \`npm run lgtm-dev round\` |
| notes | n/a | not a feature row | | someday | |
`;

describe('parseFeatureMap', () => {
  test('reads one row per table line with a known status and keeps its section', () => {
    expect(parseFeatureMap(map).map(row => [row.section, row.feature, row.status])).toStrictEqual([
      ['Pages', 'landing', 'built'],
      ['Pages', 'per-language boards', 'planned'],
      ['API', 'open case', 'building'],
    ]);
  });

  test('extracts every backticked path from the code cell', () => {
    expect(parseFeatureMap(map)[0]?.code).toStrictEqual(['src/app/page.tsx', 'src/ui/bits.tsx']);
  });
});

describe('findDrift', () => {
  test('reports built and building rows whose code is missing, and ignores planned rows', () => {
    const onDisk = new Set(['src/app/page.tsx']);
    expect(findDrift(parseFeatureMap(map), file => onDisk.has(file))).toStrictEqual([
      { feature: 'landing', missing: ['src/ui/bits.tsx'] },
      { feature: 'open case', missing: ['src/app/api/cases/[date]/open/route.ts'] },
    ]);
  });
});

describe('featureMapReport', () => {
  test('fails with check when a built row points at a missing path', () => {
    const result = featureMapReport({ check: true, exists: file => file === 'src/app/page.tsx', markdown: map });
    expect(result.code).toBe(1);
    expect(result.report).toContain('landing: src/ui/bits.tsx');
  });

  test('passes when only planned rows point at missing paths', () => {
    const result = featureMapReport({ check: true, exists: file => !file.includes('[lang]'), markdown: map });
    expect(result.code).toBe(0);
    expect(result.report).toContain('feature map matches the code');
  });

  test('reports drift without failing when check is off', () => {
    const result = featureMapReport({ check: false, exists: () => false, markdown: map });
    expect(result.code).toBe(0);
    expect(result.report).toContain('2 rows point at code that does not exist');
  });

  test('fails with check on a map with no rows, so a broken table never passes quietly', () => {
    const result = featureMapReport({ check: true, exists: () => true, markdown: '# Map\n' });
    expect(result.code).toBe(1);
    expect(result.report).toContain('no feature rows');
  });

  test('counts rows by status', () => {
    const result = featureMapReport({ check: false, exists: () => true, markdown: map });
    expect(result.counts).toStrictEqual({ planned: 1, building: 1, built: 1, cut: 0 });
  });
});
