import { createServer, type Server } from 'node:net';
import { afterEach, describe, expect, test } from 'vitest';
import { firstFreePort } from './port';

const held: Server[] = [];
const hold = (port: number) =>
  new Promise<void>((resolve, reject) => {
    const server = createServer().listen(port, '::', () => resolve());
    server.on('error', reject);
    held.push(server);
  });

afterEach(async () => {
  await Promise.all(held.splice(0).map(server => new Promise(resolve => server.close(resolve))));
});

describe('firstFreePort', () => {
  test('returns the start port when it is free', async () => {
    const start = 47310;
    expect(await firstFreePort(start)).toBe(start);
  });

  test('steps past ports that are taken', async () => {
    const start = 47320;
    await hold(start);
    await hold(start + 1);
    expect(await firstFreePort(start)).toBe(start + 2);
  });
});
