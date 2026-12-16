import type { Business, ReviewsResponse } from '@bookme/contracts';
import { countWord, formatDayRange, formatNumber, t, type Lang } from '@bookme/i18n';

const clock = (hhmm: string): string => hhmm.replace(/^0/, '');

/** Rating, one quote and opening hours under the scene. */
export function Strip({
  business,
  reviews,
  lang,
}: {
  business: Business;
  reviews: ReviewsResponse | null;
  lang: Lang;
}) {
  const quote = reviews?.reviews.find((r) => r.rating === 5) ?? reviews?.reviews[0];
  const hours = business.openingHours;
  const first = hours[0];
  const sameHours = hours.every((h) => h.opens === first?.opens && h.closes === first?.closes);
  return (
    <section className="strip" aria-label={business.name}>
      {reviews && reviews.count > 0 ? (
        <p className="strip-rating">
          <span className="strip-average">{formatNumber(reviews.average, lang)}</span>
          <span className="strip-stars" aria-hidden="true">
            ★★★★★
          </span>
          <span className="muted">
            {t(lang, 'reviews.summary', {
              average: formatNumber(reviews.average, lang),
              count: countWord(reviews.count, lang),
            })}
          </span>
        </p>
      ) : null}
      {quote ? (
        <blockquote className="strip-quote">
          <p>{lang === 'pl' ? `„${quote.text}”` : `“${quote.text}”`}</p>
          <footer className="muted">{quote.author}</footer>
        </blockquote>
      ) : null}
      {first && sameHours ? (
        <p className="strip-hours">
          {t(lang, 'strip.hours', {
            days: formatDayRange(
              hours.map((h) => h.weekday),
              lang,
            ),
            opens: clock(first.opens),
            closes: clock(first.closes),
          })}
        </p>
      ) : null}
    </section>
  );
}
