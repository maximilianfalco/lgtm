import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';

// On globalThis so dev reloads reuse the client instead of opening new connections each time.
const clients = ((globalThis as { lgtmPrisma?: Map<string, PrismaClient> }).lgtmPrisma ??= new Map());

/** One client per url, made on first use. One connection each, since every serverless instance opens its own. */
export function prismaFor(url: string): PrismaClient {
  let client = clients.get(url);
  if (!client) {
    client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 1, connectionTimeoutMillis: 5_000 }) });
    clients.set(url, client);
  }
  return client;
}
