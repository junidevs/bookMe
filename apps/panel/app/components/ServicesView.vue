<script setup lang="ts">
import type { Business } from '@bookme/contracts';
import {
  formatDuration,
  formatPrice,
  formatWeekday,
  t,
  type Lang,
  type MessageKey,
} from '@bookme/i18n';
import { serviceIcons } from '@bookme/ui/icons';

/** What the booking page offers: services with price and length, and the opening hours. */
const props = defineProps<{ lang: Lang; business: Business | null; loaded: boolean }>();

const text = (key: MessageKey, params?: Record<string, string | number>): string =>
  t(props.lang, key, params);

// 2024-01-01 was a Monday, so day w of that week has the ISO weekday w.
const weekdays = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
  weekday,
  name: formatWeekday(`2024-01-0${weekday}`, props.lang, 'long'),
}));

const hoursOf = (weekday: number): string => {
  const day = props.business?.openingHours.find((d) => d.weekday === weekday);
  return day ? `${day.opens}–${day.closes}` : text('services.closed');
};
</script>

<template>
  <div class="dash">
    <p v-if="!business && !loaded" class="muted" role="status">…</p>
    <p v-else-if="!business" role="alert" class="error">{{ text('error.generic') }}</p>
    <template v-else>
      <ul class="tiles">
        <li v-for="(service, index) in business.services" :key="service.id" class="card tile">
          <svg class="tile-icon" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
            <path :d="serviceIcons[service.icon]" />
          </svg>
          <h2 class="tile-name">{{ service.name[lang] }}</h2>
          <dl class="facts">
            <div>
              <dt>{{ text('services.price') }}</dt>
              <dd>{{ formatPrice(service.priceMinor, service.currency, lang) }}</dd>
            </div>
            <div>
              <dt>{{ text('services.duration') }}</dt>
              <dd>{{ formatDuration(service.durationMinutes, lang) }}</dd>
            </div>
          </dl>
          <p class="muted small">
            {{ text('services.station', { n: index < 3 ? index + 1 : 1 }) }}
          </p>
        </li>
      </ul>

      <section class="card" aria-labelledby="hours-title">
        <h2 id="hours-title">{{ text('dash.hours') }}</h2>
        <dl class="hours">
          <div v-for="day in weekdays" :key="day.weekday" class="hours-row">
            <dt>{{ day.name }}</dt>
            <dd :class="{ muted: hoursOf(day.weekday) === text('services.closed') }">
              {{ hoursOf(day.weekday) }}
            </dd>
          </div>
        </dl>
      </section>
      <p class="muted small">{{ text('services.readOnly') }}</p>
    </template>
  </div>
</template>
