import { Body, Controller, Headers, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { strictLimit } from '../common/throttler.ts';
import {
  businessParamsSchema,
  createBookingSchema,
  idempotencyKeySchema,
  type Booking,
  type CreateBooking,
} from '@bookme/contracts';
import { ApiException } from '../common/errors.ts';
import { Public } from '../common/public.decorator.ts';
import { BookingsService } from './bookings.service.ts';

@Public()
@Controller('api/v1/businesses/:slug/bookings')
export class BookingsController {
  constructor(@Inject(BookingsService) private readonly bookings: BookingsService) {}

  /** Stricter than the default limit: RATE_LIMIT_STRICT_PER_MINUTE (10) from one address. */
  @Throttle({ default: { limit: strictLimit(), ttl: 60_000 } })
  @Post()
  @HttpCode(201)
  create(
    @Param({ schema: businessParamsSchema }) params: { slug: string },
    @Body({ schema: createBookingSchema }) body: CreateBooking,
    @Headers('idempotency-key') key: string | undefined,
  ): Promise<Booking> {
    // `@Headers` takes no schema, so the header is checked here.
    if (key !== undefined && !idempotencyKeySchema.safeParse(key).success) {
      throw new ApiException('validation_failed', 400, [
        { path: 'idempotency-key', message: 'Invalid idempotency key' },
      ]);
    }
    return this.bookings.create(params.slug, body, key ?? null);
  }
}
