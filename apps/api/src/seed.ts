import { createSql } from './database/database.ts';
import { seed } from './database/seed.ts';
import { loadDatabaseEnv } from './env.ts';

const env = loadDatabaseEnv();
const sql = createSql(env);
try {
  const result = await seed(sql, { ownerEmail: env.DEMO_OWNER_EMAIL });
  console.log(`seeded ${result.business}: ${result.bookings} demo booking(s)`);
} finally {
  await sql.end({ timeout: 5 });
}
