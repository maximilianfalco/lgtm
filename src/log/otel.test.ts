import { diag } from '@opentelemetry/api';
import { logs, type LogRecord } from '@opentelemetry/api-logs';
import type { ReadableLogRecord } from '@opentelemetry/sdk-logs';
import { BatchLogRecordProcessor, InMemoryLogRecordExporter, LoggerProvider } from '@opentelemetry/sdk-logs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createLogger } from './log';
import { otelStream, posthogLogExport, reportExportErrors, toLogRecord } from './otel';

describe('toLogRecord', () => {
  test('maps the pino level, message and time, and keeps the rest as attributes', () => {
    const line = JSON.stringify({ level: 40, time: 1_796_000_000_000, pid: 1, hostname: 'h', msg: 'draft rejected', date: '2026-12-03', attempt: 2 });
    expect(toLogRecord(line)).toEqual({
      severityNumber: 13,
      severityText: 'WARN',
      body: 'draft rejected',
      timestamp: 1_796_000_000_000,
      attributes: { date: '2026-12-03', attempt: 2 },
    });
  });

  test('nested values become json strings, since otel attributes are flat', () => {
    const line = JSON.stringify({ level: 50, time: 1, msg: 'failed', err: { type: 'Error', message: 'boom' }, failed: [{ date: 'x' }] });
    expect(toLogRecord(line).attributes).toEqual({ err: '{"type":"Error","message":"boom"}', failed: '[{"date":"x"}]' });
  });
});

describe('otelStream', () => {
  test('sends each log line after redaction, so a token never leaves', () => {
    const records: LogRecord[] = [];
    const logger = createLogger(otelStream({ logger: { emit: record => records.push(record) } }), 'info');
    logger.info({ token: 'secret-open-token', date: '2026-12-01' }, 'case opened');
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ severityText: 'INFO', body: 'case opened', attributes: { token: '[redacted]', date: '2026-12-01' } });
  });
});

describe('flushing within the request', () => {
  afterEach(() => logs.disable());

  test('back to back lines are all exported by the promises handed to waitUntil, not left for the batch timer', async () => {
    const exporter = new InMemoryLogRecordExporter();
    logs.setGlobalLoggerProvider(new LoggerProvider({ processors: [new BatchLogRecordProcessor({ exporter, scheduledDelayMillis: 60_000 })] }));
    const pending: Promise<unknown>[] = [];
    const logger = createLogger(otelStream({ waitUntil: promise => pending.push(promise) }), 'info');
    logger.warn({ date: '2026-12-01' }, 'open rejected');
    logger.error({ date: '2026-12-01' }, 'daily puzzle failed');
    expect(pending).toHaveLength(2);
    await Promise.all(pending);
    expect(exporter.getFinishedLogRecords().map(r => r.body)).toEqual(['open rejected', 'daily puzzle failed']);
  });
});

describe('reportExportErrors', () => {
  afterEach(() => {
    logs.disable();
    diag.disable();
    vi.restoreAllMocks();
  });

  test('a rejected export reaches the error output, and the flush still resolves', async () => {
    const printed: unknown[] = [];
    const quiet = () => {};
    reportExportErrors({ error: (...args) => printed.push(...args), warn: quiet, info: quiet, debug: quiet, verbose: quiet });
    const rejecting = {
      export: (_records: ReadableLogRecord[], done: (result: { code: number; error?: Error }) => void) => done({ code: 1, error: new Error('Unauthorized: HTTP 401') }),
      shutdown: async () => {},
      forceFlush: async () => {},
    };
    logs.setGlobalLoggerProvider(new LoggerProvider({ processors: [new BatchLogRecordProcessor({ exporter: rejecting, scheduledDelayMillis: 60_000 })] }));
    const pending: Promise<unknown>[] = [];
    createLogger(otelStream({ waitUntil: promise => pending.push(promise) }), 'info').error({ date: '2026-12-01' }, 'daily puzzle failed');
    await expect(Promise.all(pending)).resolves.toBeDefined();
    await vi.waitFor(() => expect(JSON.stringify(printed)).toContain('HTTP 401'));
  });
});

describe('posthogLogExport', () => {
  test('is off without a key', () => {
    expect(posthogLogExport({ key: undefined, host: 'https://us.i.posthog.com' })).toBeNull();
  });

  test('posts to the logs endpoint of the region with the project token as a bearer', () => {
    expect(posthogLogExport({ key: 'phc_test', host: 'https://eu.i.posthog.com' })).toEqual({
      url: 'https://eu.i.posthog.com/i/v1/logs',
      headers: { Authorization: 'Bearer phc_test' },
    });
  });

  test('defaults to the us region', () => {
    expect(posthogLogExport({ key: 'phc_test', host: undefined })?.url).toBe('https://us.i.posthog.com/i/v1/logs');
  });
});
