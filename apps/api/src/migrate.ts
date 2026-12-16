import { createSql } from './database/database.ts';
import { migrate } from './database/migrate.ts';
import { loadDatabaseEnv } from './env.ts';

const sql = createSql(loadDatabaseEnv());
try {
  const applied = await migrate(sql, (line) => console.log(line));
  console.log(applied.length ? `applied ${applied.length} migration(s)` : 'database is up to date');
} finally {
  await sql.end({ timeout: 5 });
}
