import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import {
  businessParamsSchema,
  nextSlotsQuerySchema,
  slotsQuerySchema,
  type Business,
  type NextSlotsResponse,
  type SlotsQuery,
  type SlotsResponse,
} from '@bookme/contracts';
import { Public } from '../common/public.decorator.ts';
import { BusinessesService } from './businesses.service.ts';

@Public()
@Controller('api/v1/businesses/:slug')
export class BusinessesController {
  constructor(@Inject(BusinessesService) private readonly businesses: BusinessesService) {}

  @Get()
  async get(@Param({ schema: businessParamsSchema }) params: { slug: string }): Promise<Business> {
    const { id: _id, ...business } = await this.businesses.findBySlug(params.slug);
    return business;
  }

  @Get('slots')
  slots(
    @Param({ schema: businessParamsSchema }) params: { slug: string },
    @Query({ schema: slotsQuerySchema }) query: SlotsQuery,
  ): Promise<SlotsResponse> {
    return this.businesses.slots(params.slug, query.serviceId, query.date);
  }

  @Get('slots/next')
  next(
    @Param({ schema: businessParamsSchema }) params: { slug: string },
    @Query({ schema: nextSlotsQuerySchema }) query: { limit?: number },
  ): Promise<NextSlotsResponse> {
    return this.businesses.nextSlots(params.slug, query.limit ?? 3);
  }
}
