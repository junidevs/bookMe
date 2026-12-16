<script setup lang="ts">
import type { ReviewsResponse } from '@bookme/contracts';
import { formatLongDate, formatNumber, t, type Lang, type MessageKey } from '@bookme/i18n';

/** The salon's reviews, as the booking page shows them. */
const props = defineProps<{
  lang: Lang;
  timeZone: string;
  reviews: ReviewsResponse | null;
  loaded: boolean;
}>();

const text = (key: MessageKey, params?: Record<string, string | number>): string =>
  t(props.lang, key, params);

const dateOf = (iso: string): string =>
  formatLongDate(
    new Intl.DateTimeFormat('en-CA', { timeZone: props.timeZone }).format(new Date(iso)),
    props.lang,
  );
</script>

<template>
  <div class="dash">
    <p v-if="!reviews && !loaded" class="muted" role="status">…</p>
    <p v-else-if="!reviews" role="alert" class="error">{{ text('error.generic') }}</p>
    <template v-else>
      <article class="card stat wide">
        <p class="stat-label">{{ text('dash.rating') }}</p>
        <p class="stat-value">{{ formatNumber(reviews.average, lang) }}</p>
        <p class="stat-note">
          {{
            text('reviews.summary', {
              average: formatNumber(reviews.average, lang),
              count: reviews.count,
            })
          }}
        </p>
      </article>
      <p v-if="reviews.reviews.length === 0" class="muted">{{ text('reviewsPanel.empty') }}</p>
      <ul v-else class="review-list">
        <li v-for="review in reviews.reviews" :key="review.id" class="card review">
          <bookme-stars
            :rating="review.rating"
            :label="text('reviews.stars', { rating: review.rating })"
          ></bookme-stars>
          <p class="review-text">{{ review.text }}</p>
          <p class="muted small">{{ review.author }} · {{ dateOf(review.createdAt) }}</p>
        </li>
      </ul>
    </template>
  </div>
</template>
