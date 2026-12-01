import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

for (const file of ['.env', '.env.local']) if (existsSync(file)) process.loadEnvFile(file);

// The CLI runs migrations, which the transaction pooler cannot do, so it gets the direct or session url.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: process.env.DIRECT_URL ?? process.env.DATABASE_URL },
});
