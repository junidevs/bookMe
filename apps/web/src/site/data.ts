import {
  createClient,
  type Business,
  type NextSlotsResponse,
  type ReviewsResponse,
} from '@bookme/contracts';
import { headers } from 'next/headers';
import { env } from '../env.ts';
import { forwardedHeaders } from './forwarded.ts';

export interface PageData {
  slug: string;
  business: Business | null;
  reviews: ReviewsResponse | null;
  nextSlots: NextSlotsResponse | null;
}

const value = <T>(r: PromiseSettledResult<T>): T | null =>
  r.status === 'fulfilled' ? r.value : null;

/** Everything the page shows as text. A missing part leaves the widgets to load on their own. */
export async function loadPage(): Promise<PageData> {
  const api = createClient({
    baseUrl: env.API_INTERNAL_URL,
    retries: 1,
    timeout: 3000,
    headers: forwardedHeaders(await headers()),
  });
  const slug = env.BUSINESS_SLUG;
  const [business, reviews, nextSlots] = await Promise.allSettled([
    api.getBusiness(slug),
    api.getReviews(slug),
    api.getNextSlots(slug, 3),
  ]);
  return { slug, business: value(business), reviews: value(reviews), nextSlots: value(nextSlots) };
}
