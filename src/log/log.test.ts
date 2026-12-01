import { Writable } from 'node:stream';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createLogger } from './log';

const capture = () => {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk, _enc, done) {
      lines.push(JSON.parse(chunk.toString()));
      done();
    },
  });
  return { lines, stream };
};

afterEach(() => vi.unstubAllEnvs());

describe('createLogger', () => {
  test('writes one json line with the message and fields', () => {
    const { lines, stream } = capture();
    createLogger(stream, 'info').info({ date: '2026-12-02', timeMs: 4200 }, 'result recorded');
    expect(lines[0]).toMatchObject({ level: 30, msg: 'result recorded', date: '2026-12-02', timeMs: 4200 });
  });

  test('never prints a token, at the top or one level down', () => {
    const { lines, stream } = capture();
    createLogger(stream, 'info').info({ token: 'secret-a', body: { token: 'secret-b' } }, 'sent');
    expect(JSON.stringify(lines[0])).not.toMatch(/secret-a|secret-b/);
    expect(lines[0]).toMatchObject({ token: '[redacted]', body: { token: '[redacted]' } });
  });

  test('drops lines under the level', () => {
    const { lines, stream } = capture();
    const log = createLogger(stream, 'warn');
    log.info('quiet');
    log.warn('loud');
    expect(lines.map(line => line.msg)).toEqual(['loud']);
  });

  test('takes its level from LOG_LEVEL when none is passed', () => {
    vi.stubEnv('LOG_LEVEL', 'debug');
    expect(createLogger(capture().stream).level).toBe('debug');
  });
});
