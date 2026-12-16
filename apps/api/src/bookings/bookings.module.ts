import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module.ts';
import { BookingsController } from './bookings.controller.ts';
import { BookingsService } from './bookings.service.ts';

@Module({
  imports: [BusinessesModule],
  controllers: [BookingsController],
  providers: [BookingsService],
})
export class BookingsModule {}
