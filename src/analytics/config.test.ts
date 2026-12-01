import { describe, expect, test } from 'vitest';
import { posthogOptions, posthogRewrites } from './config';

const env = { key: 'phc_test', host: 'https://us.i.posthog.com', environment: 'production' };

describe('posthogOptions', () => {
  test('is off without a key, so local dev sends nothing', () => {
    expect(posthogOptions({ ...env, key: undefined })).toBeNull();
  });

  test('sends through our own /ingest, keeps no cookies, and tags the environment', () => {
    expect(posthogOptions(env)).toEqual({
      key: 'phc_test',
      config: { api_host: '/ingest', ui_host: 'https://us.posthog.com', persistence: 'localStorage', defaults: '2026-08-30' },
      register: { environment: 'production' },
    });
  });

  test('reads the eu region from the host', () => {
    expect(posthogOptions({ ...env, host: 'https://eu.i.posthog.com' })?.config.ui_host).toBe('https://eu.posthog.com');
  });

  test('a deploy with no VERCEL_ENV is tagged development', () => {
    expect(posthogOptions({ ...env, environment: undefined })?.register).toEqual({ environment: 'development' });
  });
});

describe('posthogRewrites', () => {
  test('proxies the static assets first, then everything else, to the right region', () => {
    expect(posthogRewrites('https://eu.i.posthog.com')).toEqual([
      { source: '/ingest/static/:path*', destination: 'https://eu-assets.i.posthog.com/static/:path*' },
      { source: '/ingest/:path*', destination: 'https://eu.i.posthog.com/:path*' },
    ]);
  });

  test('defaults to the us region when no host is set', () => {
    expect(posthogRewrites(undefined)[1].destination).toBe('https://us.i.posthog.com/:path*');
  });
});
