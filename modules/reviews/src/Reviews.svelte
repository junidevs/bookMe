<script lang="ts">
  import type { ReviewsResponse } from '@bookme/contracts';
  import { countWord, formatNumber, locale, t, type Lang } from '@bookme/i18n';

  let { data, lang }: { data: ReviewsResponse; lang: Lang } = $props();

  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'long', year: 'numeric' }).format(
      new Date(iso),
    );
</script>

<section class="reviews" aria-labelledby="reviews-title">
  <header>
    <h2 id="reviews-title">{t(lang, 'reviews.title')}</h2>
    <p class="summary">
      <bookme-stars rating={data.average} label={t(lang, 'reviews.stars', { rating: formatNumber(data.average, lang) })}></bookme-stars>
      <span>{t(lang, 'reviews.summary', { average: formatNumber(data.average, lang), count: countWord(data.count, lang) })}</span>
    </p>
  </header>
  <ul>
    {#each data.reviews as review (review.id)}
      <li>
        <div class="meta">
          <strong>{review.author}</strong>
          <bookme-stars rating={review.rating} label={t(lang, 'reviews.stars', { rating: review.rating })}></bookme-stars>
        </div>
        <p class="text">{review.text}</p>
        <p class="date"><time datetime={review.createdAt}>{date(review.createdAt)}</time></p>
      </li>
    {/each}
  </ul>
</section>
