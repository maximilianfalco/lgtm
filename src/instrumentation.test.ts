import { afterEach, expect, test, vi } from 'vitest';

const registerOTel = vi.fn();
vi.mock('@vercel/otel', () => ({ registerOTel }));

afterEach(() => vi.unstubAllEnvs());

test('sends logs to PostHog and turns off span export, which has no endpoint and would hit localhost', async () => {
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
  vi.stubEnv('NEXT_RUNTIME', 'nodejs');
  const { register } = await import('./instrumentation');
  await register();
  expect(registerOTel).toHaveBeenCalledWith(expect.objectContaining({ serviceName: 'lgtm', spanProcessors: [] }));
  expect(registerOTel.mock.calls[0][0].logRecordProcessors).toHaveLength(1);
});
