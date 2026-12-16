import {
  Global,
  Inject,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ENV, type Env } from '../env.ts';
import { AuditService } from './audit.service.ts';
import { createSql, SQL, type Sql } from './database.ts';

@Global()
@Module({})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  static forRoot(env: Env, sql: Sql = createSql(env)): DynamicModule {
    return {
      module: DatabaseModule,
      providers: [{ provide: ENV, useValue: env }, { provide: SQL, useValue: sql }, AuditService],
      exports: [ENV, SQL, AuditService],
    };
  }

  /** Graceful shutdown: let running queries finish, then close the pool. */
  async onApplicationShutdown(): Promise<void> {
    await this.sql.end({ timeout: 5 });
  }
}
