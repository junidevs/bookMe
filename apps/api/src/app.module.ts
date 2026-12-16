import { Module, StandardSchemaValidationPipe, type DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthGuard } from './auth/auth.guard.ts';
import { AuthModule } from './auth/auth.module.ts';
import { BookingsModule } from './bookings/bookings.module.ts';
import { BusinessesModule } from './businesses/businesses.module.ts';
import { ErrorFilter } from './common/error.filter.ts';
import { ApiException } from './common/errors.ts';
import { BookmeThrottlerGuard, PostgresThrottlerStorage } from './common/throttler.ts';
import { DatabaseModule } from './database/database.module.ts';
import { SQL, type Sql } from './database/database.ts';
import type { Env } from './env.ts';
import { HealthModule } from './health/health.controller.ts';
import { PanelModule } from './panel/panel.controller.ts';
import { ReviewsModule } from './reviews/reviews.controller.ts';

@Module({})
export class AppModule {
  static forRoot(env: Env, sql?: Sql): DynamicModule {
    return {
      module: AppModule,
      imports: [
        DatabaseModule.forRoot(env, sql),
        ThrottlerModule.forRootAsync({
          inject: [SQL],
          // The default name keeps the header plain `Retry-After`.
          useFactory: (db: Sql) => ({
            throttlers: [{ ttl: 60_000, limit: env.RATE_LIMIT_PER_MINUTE }],
            storage: new PostgresThrottlerStorage(db),
          }),
        }),
        BusinessesModule,
        BookingsModule,
        ReviewsModule,
        AuthModule,
        PanelModule,
        HealthModule,
      ],
      providers: [
        // Without this pipe Nest ignores `{ schema }` and lets bad data through.
        {
          provide: APP_PIPE,
          useValue: new StandardSchemaValidationPipe({
            exceptionFactory: (issues) =>
              new ApiException(
                'validation_failed',
                400,
                issues.slice(0, 20).map((issue) => ({
                  path: (issue.path ?? [])
                    .map((p) => String(typeof p === 'object' ? p.key : p))
                    .join('.'),
                  message: issue.message,
                })),
              ),
          }),
        },
        // Order matters: the rate limit counts before the session is required.
        { provide: APP_GUARD, useClass: BookmeThrottlerGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    };
  }
}
