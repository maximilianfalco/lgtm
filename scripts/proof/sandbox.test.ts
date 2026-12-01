import { afterEach, describe, expect, test, vi } from 'vitest';

const stall = (signal?: AbortSignal) =>
  new Promise((_resolve, reject) => (signal?.aborted ? reject(signal.reason) : signal?.addEventListener('abort', () => reject(signal.reason))));

const fake = vi.hoisted(() => ({
  stop: vi.fn(),
  remove: vi.fn(),
  upload: vi.fn(),
  stdout: vi.fn(),
}));
vi.mock('@vercel/sandbox', () => ({
  APIError: class extends Error {},
  Sandbox: {
    create: async () => ({
      name: 'fake',
      stop: fake.stop,
      delete: fake.remove,
      writeFiles: fake.upload,
      runCommand: async () => ({ exitCode: 1, stdout: fake.stdout }),
    }),
  },
}));

const { dispose, sandboxRunner } = await import('./sandbox');
const job = { files: { 'code.ts': 'x' }, command: ['npx', 'vitest'] as [string, ...string[]] };

afterEach(() => {
  vi.restoreAllMocks();
  Object.values(fake).forEach(f => f.mockReset());
});

describe('sandboxRunner', () => {
  test('a stalled upload stops at the deadline and the sandbox is still stopped and deleted', async () => {
    fake.upload.mockImplementation((_files, options) => stall(options?.signal));
    const deadline = new AbortController();
    const run = sandboxRunner(job, deadline.signal);
    await vi.waitFor(() => expect(fake.upload).toHaveBeenCalled());
    deadline.abort(new Error('out of time'));
    await expect(run).rejects.toThrow('out of time');
    expect(fake.stop).toHaveBeenCalledOnce();
    expect(fake.remove).toHaveBeenCalledOnce();
  });

  test('a stalled output read stops at the deadline and the sandbox is still deleted', async () => {
    fake.stdout.mockImplementation(options => stall(options?.signal));
    const deadline = new AbortController();
    const run = sandboxRunner(job, deadline.signal);
    await vi.waitFor(() => expect(fake.stdout).toHaveBeenCalled());
    deadline.abort(new Error('out of time'));
    await expect(run).rejects.toThrow('out of time');
    expect(fake.remove).toHaveBeenCalledOnce();
  });
});

describe('dispose', () => {
  test('a stop that fails still deletes the sandbox', async () => {
    fake.stop.mockRejectedValue(new Error('stop failed'));
    const sandbox = { stop: fake.stop, delete: fake.remove } as never;
    await expect(dispose(sandbox)).rejects.toThrow('stop failed');
    expect(fake.remove).toHaveBeenCalledOnce();
  });

  test('cleanup that hangs gives up on its own 20s timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort(new Error('cleanup timed out')));
    fake.stop.mockImplementation(options => stall(options?.signal));
    fake.remove.mockImplementation(options => stall(options?.signal));
    await expect(dispose({ stop: fake.stop, delete: fake.remove } as never)).rejects.toThrow('cleanup timed out');
    expect(timeout).toHaveBeenCalledWith(20_000);
    expect(fake.remove).toHaveBeenCalledOnce();
  });
});
