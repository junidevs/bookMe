import { Controller, Get, Inject, Module, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { FastifyReply } from '../common/http.ts';
import { Public } from '../common/public.decorator.ts';
import { SQL, type Sql } from '../database/database.ts';

@Public()
@SkipThrottle()
@Controller()
export class HealthController {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  /** The process is alive. */
  @Get('healthz')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** The process can serve: the database answers. */
  @Get('readyz')
  async ready(@Res({ passthrough: true }) reply: FastifyReply): Promise<{ status: string }> {
    try {
      await this.sql`select 1`;
      return { status: 'ok' };
    } catch {
      void reply.status(503);
      return { status: 'unavailable' };
    }
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
