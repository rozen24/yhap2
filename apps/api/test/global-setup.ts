import './env';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

/** Fresh schema from the real migration files, then roles/permissions/geography. */
export default async function globalSetup() {
  const url = process.env.DATABASE_URL!;
  // The tests wipe the whole schema, so refuse to run against anything that is not clearly a test database.
  if (!/\/[^/?]*_test(\?|$)/.test(url)) {
    throw new Error(`Refusing to run tests: the database name in ${url.replace(/:[^:@/]+@/, ':***@')} must end with _test`);
  }
  const pg = new Client({ connectionString: url });
  await pg.connect();
  await pg.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  const root = join(__dirname, '..', 'prisma', 'migrations');
  for (const dir of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    await pg.query(readFileSync(join(root, dir, 'migration.sql'), 'utf8'));
  }
  await pg.end();
  const { makePrisma } = await import('../prisma/client');
  const { seedCore } = await import('../prisma/seed-core');
  const db = makePrisma(url);
  await seedCore(db);
  await db.$disconnect();
}
