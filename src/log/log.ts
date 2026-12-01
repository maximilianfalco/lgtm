import pino, { type DestinationStream, type Level, type Logger } from 'pino';
import pretty from 'pino-pretty';
import { otelStream } from './otel';

// The open token is the only secret a log line could carry.
const REDACT = ['token', '*.token', 'headers["x-lgtm-token"]'];

const defaultLevel = (): Level | 'silent' => (process.env.LOG_LEVEL as Level | undefined) ?? (process.env.VITEST ? 'silent' : 'info');

export const createLogger = (stream: DestinationStream, level = defaultLevel()): Logger =>
  pino({ level, redact: { paths: REDACT, censor: '[redacted]' } }, stream);

// Pretty lines in dev, one JSON line per event in production. A plain stream, not a transport, so no worker thread.
const console = process.env.NODE_ENV === 'production' ? pino.destination(1) : pretty({ colorize: true, ignore: 'pid,hostname', translateTime: 'SYS:HH:MM:ss' });

export const log = createLogger(pino.multistream([{ level: 'trace', stream: console }, { level: 'trace', stream: otelStream() }]));
