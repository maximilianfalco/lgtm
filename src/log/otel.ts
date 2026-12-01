import { diag, DiagConsoleLogger, DiagLogLevel, type DiagLogger } from '@opentelemetry/api';
import { logs, type Logger as OtelLogger, type LogRecord, SeverityNumber } from '@opentelemetry/api-logs';
import { waitUntil as vercelWaitUntil } from '@vercel/functions';
import { POSTHOG_US_HOST } from '@/analytics/config';

const SEVERITY: Record<number, [SeverityNumber, string]> = {
  10: [SeverityNumber.TRACE, 'TRACE'],
  20: [SeverityNumber.DEBUG, 'DEBUG'],
  30: [SeverityNumber.INFO, 'INFO'],
  40: [SeverityNumber.WARN, 'WARN'],
  50: [SeverityNumber.ERROR, 'ERROR'],
  60: [SeverityNumber.FATAL, 'FATAL'],
};

const DROPPED = new Set(['pid', 'hostname']);

const flat = (value: unknown) => (value !== null && typeof value === 'object' ? JSON.stringify(value) : value);

export function toLogRecord(line: string): LogRecord {
  const { level, time, msg, ...rest } = JSON.parse(line);
  const [severityNumber, severityText] = SEVERITY[level] ?? [SeverityNumber.INFO, 'INFO'];
  const attributes = Object.fromEntries(Object.entries(rest).filter(([key]) => !DROPPED.has(key)).map(([key, value]) => [key, flat(value)]));
  return { severityNumber, severityText, body: msg, timestamp: time, attributes: attributes as LogRecord['attributes'] };
}

type Flushable = { forceFlush?: () => Promise<void> };

export function otelStream({ logger, waitUntil = vercelWaitUntil }: { logger?: Pick<OtelLogger, 'emit'>; waitUntil?: (promise: Promise<unknown>) => void } = {}) {
  let flushed: Promise<void> = Promise.resolve();
  return {
    write: (line: string) => {
      (logger ?? logs.getLogger('lgtm')).emit(toLogRecord(line));
      const provider = logs.getLoggerProvider() as Flushable;
      if (!provider.forceFlush) return;
      // The SDK skips a flush that overlaps a running one, so each line waits its turn.
      flushed = flushed.then(() => provider.forceFlush?.()).catch(error => diag.error('log export to PostHog failed', error));
      waitUntil(flushed);
    },
  };
}

// Plain console, not the pino logger, so a failed export never tries to export itself.
export const reportExportErrors = (logger: DiagLogger = new DiagConsoleLogger()) =>
  diag.setLogger(logger, { logLevel: DiagLogLevel.ERROR, suppressOverrideMessage: true });

export function posthogLogExport({ key, host }: { key?: string; host?: string }) {
  if (!key) return null;
  return { url: `${host || POSTHOG_US_HOST}/i/v1/logs`, headers: { Authorization: `Bearer ${key}` } };
}
