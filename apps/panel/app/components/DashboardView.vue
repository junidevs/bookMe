<script setup lang="ts">
import type { Business, PanelBooking, ReviewsResponse, TeamResponse } from '@bookme/contracts';
import {
  formatDayRange,
  formatNumber,
  formatPrice,
  formatTime,
  formatWeekday,
  t,
  type Lang,
  type MessageKey,
} from '@bookme/i18n';
import { reviewsSince, type WeekSummary } from '../lib/agenda.ts';

/** The owner's first screen: this week in numbers, what is next, and the salon at a glance. */
const props = defineProps<{
  lang: Lang;
  timeZone: string;
  summary: WeekSummary;
  truncated: boolean;
  business: Business | null;
  reviews: ReviewsResponse | null;
  team: TeamResponse | null;
  owner: boolean;
}>();

const text = (key: MessageKey, params?: Record<string, string | number>): string =>
  t(props.lang, key, params);

const none = '—';

const revenue = computed(() =>
  props.summary.revenueMinor === null || !props.summary.currency
    ? none
    : formatPrice(props.summary.revenueMinor, props.summary.currency, props.lang),
);

const busiest = computed(() => Math.max(1, ...props.summary.perDay.map((d) => d.count)));

const todo = computed(() => {
  const rows: { label: string; value: string; href: string }[] = [
    { label: text('dash.todayRest'), value: String(props.summary.todayLeft), href: '#agenda' },
    { label: text('dash.tomorrow'), value: String(props.summary.tomorrow), href: '#agenda' },
  ];
  if (props.owner)
    rows.push({
      label: text('dash.invitations'),
      value: props.team ? String(props.team.invitations.length) : none,
      href: '#team',
    });
  const monthAgo = new Date(Date.now() - 30 * 86_400_000);
  rows.push({
    label: text('dash.recentReviews'),
    value: props.reviews ? String(reviewsSince(props.reviews.reviews, monthAgo)) : none,
    href: '#reviews',
  });
  return rows;
});

const hours = computed(() => {
  const days = props.business?.openingHours ?? [];
  const first = days[0];
  if (!first) return null;
  const same = days.every((d) => d.opens === first.opens && d.closes === first.closes);
  return {
    value: same ? `${first.opens}–${first.closes}` : none,
    note: formatDayRange(
      days.map((d) => d.weekday),
      props.lang,
    ),
  };
});

const serviceName = (booking: PanelBooking): string => booking.service.name[props.lang];
const dayOf = (iso: string): string =>
  new Intl.DateTimeFormat(props.lang === 'pl' ? 'pl-PL' : 'en-GB', {
    timeZone: props.timeZone,
    weekday: 'short',
    day: 'numeric',
  }).format(new Date(iso));
</script>

<template>
  <div class="dash">
    <div class="stats">
      <article class="card stat">
        <p class="stat-label">{{ text('dash.today') }}</p>
        <p class="stat-value" data-testid="stat-today">{{ summary.today }}</p>
        <p class="stat-note">{{ text('dash.todayLeft', { count: summary.todayLeft }) }}</p>
      </article>
      <article class="card stat">
        <p class="stat-label">{{ text('dash.week') }}</p>
        <p class="stat-value" data-testid="stat-week">{{ summary.upcoming }}</p>
        <p class="stat-note">{{ text('dash.weekNote') }}</p>
      </article>
      <article class="card stat">
        <p class="stat-label">{{ text('dash.revenue') }}</p>
        <p class="stat-value" data-testid="stat-revenue">{{ revenue }}</p>
        <p class="stat-note">{{ text('dash.revenueNote') }}</p>
      </article>
      <article class="card stat">
        <p class="stat-label">{{ text('dash.cancelled') }}</p>
        <p class="stat-value">{{ summary.cancelled }}</p>
        <p class="stat-note">{{ text('dash.cancelledNote') }}</p>
      </article>
    </div>
    <p v-if="truncated" class="muted">{{ text('panel.truncated') }}</p>

    <section class="card" aria-labelledby="todo-title">
      <h2 id="todo-title">{{ text('dash.todo') }}</h2>
      <ul class="todo">
        <li v-for="row in todo" :key="row.label">
          <a class="todo-row" :href="row.href">
            <span>{{ row.label }}</span>
            <span class="todo-value">{{ row.value }}</span>
          </a>
        </li>
      </ul>
    </section>

    <div class="pair">
      <section class="card" aria-labelledby="next-title">
        <div class="card-head">
          <div>
            <h2 id="next-title">{{ text('dash.next') }}</h2>
            <p class="muted small">{{ text('dash.nextNote') }}</p>
          </div>
          <a class="more" href="#agenda">{{ text('dash.all') }} <NavIcon name="arrow" /></a>
        </div>
        <p v-if="summary.next.length === 0" class="muted">{{ text('dash.noNext') }}</p>
        <ul v-else class="next">
          <li v-for="booking in summary.next" :key="booking.id" class="next-row">
            <p class="next-when">
              <span class="next-day">{{ dayOf(booking.startsAt) }}</span>
              {{ formatTime(booking.startsAt, timeZone, lang) }}
            </p>
            <p class="next-what">
              {{ serviceName(booking) }}
              <span class="muted">{{ booking.customer.name }}</span>
            </p>
          </li>
        </ul>
      </section>

      <section class="card" aria-labelledby="load-title">
        <div class="card-head">
          <div>
            <h2 id="load-title">{{ text('dash.load') }}</h2>
            <p class="muted small">{{ text('dash.loadNote') }}</p>
          </div>
        </div>
        <ul class="load">
          <li
            v-for="day in summary.perDay"
            :key="day.day"
            class="load-row"
            :aria-label="
              text('dash.loadDay', { day: formatWeekday(day.day, lang, 'long'), count: day.count })
            "
          >
            <span class="load-day" aria-hidden="true">{{ formatWeekday(day.day, lang) }}</span>
            <span class="load-track" aria-hidden="true">
              <span
                class="load-bar"
                :style="{ inlineSize: `${(day.count / busiest) * 100}%` }"
              ></span>
            </span>
            <span class="load-count" aria-hidden="true">{{ day.count }}</span>
          </li>
        </ul>
      </section>
    </div>

    <div class="stats">
      <article class="card stat">
        <p class="stat-label">{{ text('dash.services') }}</p>
        <p class="stat-value">{{ business ? business.services.length : none }}</p>
        <p class="stat-note">{{ text('dash.servicesNote') }}</p>
      </article>
      <article class="card stat">
        <p class="stat-label">{{ text('dash.rating') }}</p>
        <p class="stat-value">{{ reviews ? formatNumber(reviews.average, lang) : none }}</p>
        <p class="stat-note">
          {{ reviews ? text('dash.ratingNote', { count: reviews.count }) : '' }}
        </p>
      </article>
      <article class="card stat">
        <p class="stat-label">{{ text('dash.hours') }}</p>
        <p class="stat-value">{{ hours?.value ?? none }}</p>
        <p class="stat-note">{{ hours?.note ?? '' }}</p>
      </article>
      <article v-if="owner" class="card stat">
        <p class="stat-label">{{ text('dash.team') }}</p>
        <p class="stat-value">{{ team ? team.members.length : none }}</p>
        <p class="stat-note">{{ text('dash.teamNote') }}</p>
      </article>
    </div>
  </div>
</template>
