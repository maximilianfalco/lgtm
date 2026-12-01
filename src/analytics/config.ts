import type { PostHogConfig } from 'posthog-js';

export const POSTHOG_US_HOST = 'https://us.i.posthog.com';

/** PostHog's init settings, or null without a key (local dev). Events go through our own /ingest so ad blockers drop fewer. */
export function posthogOptions({ key, host, environment }: { key?: string; host?: string; environment?: string }) {
  if (!key) return null;
  const region = host?.match(/\/\/(\w+)\.i\.posthog\.com/)?.[1] ?? 'us';
  // localStorage keeps the anonymous id without setting a cookie.
  const config: Partial<PostHogConfig> = { api_host: '/ingest', ui_host: `https://${region}.posthog.com`, persistence: 'localStorage', defaults: '2026-08-30' };
  return { key, config, register: { environment: environment || 'development' } };
}

/** The /ingest proxy. Static assets need their own rule, and it must come first. */
export function posthogRewrites(host: string | undefined) {
  const api = host || POSTHOG_US_HOST;
  return [
    { source: '/ingest/static/:path*', destination: `${api.replace('.i.posthog.com', '-assets.i.posthog.com')}/static/:path*` },
    { source: '/ingest/:path*', destination: `${api}/:path*` },
  ];
}
