import { createServer } from 'node:net';

// Bind on '::' like next dev does. A check on 127.0.0.1 misses a server that only holds the IPv6 port.
const isFree = (port: number) =>
  new Promise<boolean>(resolve => {
    const server = createServer()
      .once('error', () => resolve(false))
      .listen(port, '::', () => server.close(() => resolve(true)));
  });

/** The first free port from `start` up. */
export async function firstFreePort(start: number): Promise<number> {
  for (let port = start; port < start + 100; port++) if (await isFree(port)) return port;
  throw new Error(`no free port from ${start} to ${start + 99}`);
}
