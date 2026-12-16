import type { Sql } from './database.ts';
import { migrations } from './migrations.ts';

/** Applies pending migrations. Safe to run from several pods at once. */
export async function migrate(sql: Sql, log: (line: string) => void = () => {}): Promise<string[]> {
  const applied: string[] = [];
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('bookme.migrations'))`;
    await tx`
      create table if not exists schema_migrations (
        id text primary key,
        applied_at timestamptz not null default now()
      )`;
    const done = new Set(
      (await tx<{ id: string }[]>`select id from schema_migrations`).map((r) => r.id),
    );
    for (const migration of migrations) {
      if (done.has(migration.id)) continue;
      await tx.unsafe(migration.sql);
      await tx`insert into schema_migrations (id) values (${migration.id})`;
      applied.push(migration.id);
      log(`migrated ${migration.id}`);
    }
  });
  return applied;
}
