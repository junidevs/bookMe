import { Controller, Get, Inject, Module, Param } from '@nestjs/common';
import { businessParamsSchema, type ReviewsResponse } from '@bookme/contracts';
import { BusinessesModule } from '../businesses/businesses.module.ts';
import { BusinessesService } from '../businesses/businesses.service.ts';
import { Public } from '../common/public.decorator.ts';
import { SQL, type Sql } from '../database/database.ts';

@Public()
@Controller('api/v1/businesses/:slug/reviews')
export class ReviewsController {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(BusinessesService) private readonly businesses: BusinessesService,
  ) {}

  @Get()
  async list(
    @Param({ schema: businessParamsSchema }) params: { slug: string },
  ): Promise<ReviewsResponse> {
    const business = await this.businesses.findBySlug(params.slug);
    const rows = await this.sql<
      { id: string; author: string; rating: number; body: string; created_at: Date }[]
    >`
      select id, author, rating, body, created_at from reviews
      where business_id = ${business.id} order by created_at desc limit 100`;
    const count = rows.length;
    const average = count === 0 ? 0 : rows.reduce((sum, r) => sum + r.rating, 0) / count;
    return {
      average: Math.round(average * 10) / 10,
      count,
      reviews: rows.map((r) => ({
        id: r.id,
        author: r.author,
        rating: r.rating,
        text: r.body,
        createdAt: r.created_at.toISOString(),
      })),
    };
  }
}

@Module({ imports: [BusinessesModule], controllers: [ReviewsController] })
export class ReviewsModule {}
