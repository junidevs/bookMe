<script setup lang="ts">
import {
  ApiError,
  addDays,
  createClient,
  localDate,
  type Business,
  type MeResponse,
  type PanelBooking,
  type ReviewsResponse,
  type TeamResponse,
} from '@bookme/contracts';
import { formatLongDate, formatTime, t, type Lang, type MessageKey } from '@bookme/i18n';
import type { NavIconName } from './components/NavIcon.vue';
import { groupByDay, summarizeWeek } from './lib/agenda.ts';

const api = createClient({ credentials: 'same-origin' });
const lang = useLang();
const { mode, next: nextMode } = useMode();
const text = (key: MessageKey, params?: Record<string, string | number>): string =>
  t(lang.value, key, params);

type State = 'loading' | 'signed-out' | 'ready' | 'error';
const state = ref<State>('loading');
const me = ref<MeResponse | null>(null);
const bookings = ref<PanelBooking[]>([]);
const truncated = ref(false);
const timeZone = ref('Europe/Warsaw');
const from = ref('');
const busy = ref<string | null>(null);
const problem = ref('');
const loginFailed = new URLSearchParams(location.search).get('login') === 'failed';
const days = 7;

/** The first week, from today: what the dashboard counts. */
const week = ref<PanelBooking[]>([]);
const weekTruncated = ref(false);
const weekFrom = ref('');
const business = ref<Business | null>(null);
const reviews = ref<ReviewsResponse | null>(null);
const team = ref<TeamResponse | null>(null);
/** The extras were asked for at least once, so a missing part is an error, not loading. */
const extrasDone = ref(false);

const loginUrl = '/api/auth/login?returnTo=/panel/';

// ---- sections: one page, the address after # says which ----
type Section = 'dashboard' | 'agenda' | 'team' | 'services' | 'reviews';
const sections: readonly Section[] = ['dashboard', 'agenda', 'team', 'services', 'reviews'];
const isSection = (value: string): value is Section => sections.includes(value as Section);
const hashSection = (): Section => {
  const value = location.hash.slice(1);
  return isSection(value) ? value : 'dashboard';
};
const section = ref<Section>(hashSection());
const owner = computed(() => me.value?.business?.role !== 'staff');
/** Staff have no team page; an old link to it opens the dashboard. */
const view = computed<Section>(() =>
  section.value === 'team' && !owner.value ? 'dashboard' : section.value,
);
const heading = ref<HTMLElement | null>(null);

function onHashChange(): void {
  section.value = hashSection();
  if (section.value === 'dashboard' && state.value === 'ready') void loadExtras();
  // Like a new page: the title of the section gets the focus.
  void nextTick(() => heading.value?.focus());
}

const item = (id: Section, label: MessageKey, icon: NavIconName) => ({ id, label, icon });

const nav = computed(() => {
  return {
    main: [item('dashboard', 'nav.dashboard', 'dashboard')],
    salon: [
      item('agenda', 'nav.agenda', 'agenda'),
      ...(owner.value ? [item('team', 'nav.team', 'team')] : []),
    ],
    catalog: [
      item('services', 'nav.services', 'services'),
      item('reviews', 'nav.reviews', 'reviews'),
    ],
  };
});

const titles: Record<Section, { title: MessageKey; subtitle: MessageKey }> = {
  dashboard: { title: 'nav.dashboard', subtitle: 'dash.subtitle' },
  agenda: { title: 'panel.title', subtitle: 'agenda.subtitle' },
  team: { title: 'team.title', subtitle: 'team.intro' },
  services: { title: 'nav.services', subtitle: 'services.subtitle' },
  reviews: { title: 'reviews.title', subtitle: 'reviewsPanel.subtitle' },
};

// ---- data ----
async function load(): Promise<void> {
  problem.value = '';
  try {
    if (!me.value) me.value = await api.me();
    if (!me.value.business) {
      state.value = 'ready';
      return;
    }
    timeZone.value = me.value.business.timeZone;
    const today = localDate(new Date(), timeZone.value);
    if (!from.value) from.value = today;
    const result = await api.panelBookings({ from: from.value, days, limit: 200 });
    bookings.value = result.bookings;
    truncated.value = result.truncated;
    timeZone.value = result.timeZone;
    if (from.value === today) {
      week.value = result.bookings;
      weekTruncated.value = result.truncated;
      weekFrom.value = today;
    }
    state.value = 'ready';
    void loadExtras(weekFrom.value === today);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      me.value = null;
      state.value = 'signed-out';
    } else {
      state.value = 'error';
    }
  }
}

/** What the dashboard adds to the agenda. Each part may fail alone: it then shows a dash. */
async function loadExtras(weekLoaded = false): Promise<void> {
  const slug = me.value?.business?.slug;
  if (!slug) return;
  const today = localDate(new Date(), timeZone.value);
  const tasks: Promise<unknown>[] = [
    api.getBusiness(slug).then(
      (b) => (business.value = b),
      () => undefined,
    ),
    api.getReviews(slug).then(
      (r) => (reviews.value = r),
      () => undefined,
    ),
  ];
  if (owner.value)
    tasks.push(
      api.team().then(
        (r) => (team.value = r),
        () => undefined,
      ),
    );
  if (!weekLoaded)
    tasks.push(
      api.panelBookings({ from: today, days, limit: 200 }).then(
        (r) => {
          week.value = r.bookings;
          weekTruncated.value = r.truncated;
          weekFrom.value = today;
          return undefined;
        },
        () => undefined,
      ),
    );
  await Promise.all(tasks);
  extrasDone.value = true;
}

const summary = computed(() =>
  summarizeWeek(week.value, business.value?.services ?? null, {
    from: weekFrom.value || localDate(new Date(), timeZone.value),
    days,
    now: new Date(),
    timeZone: timeZone.value,
  }),
);

const groups = computed(() => groupByDay(bookings.value, timeZone.value));

const time = (iso: string): string => formatTime(iso, timeZone.value, lang.value);

function shift(by: number): void {
  from.value = addDays(from.value, by);
  void load();
}

async function cancel(booking: PanelBooking): Promise<void> {
  const question = text('panel.cancelConfirm', {
    customer: booking.customer.name,
    time: `${formatLongDate(localDate(new Date(booking.startsAt), timeZone.value), lang.value)}, ${time(booking.startsAt)}`,
  });
  if (!window.confirm(question)) return;
  busy.value = booking.id;
  problem.value = '';
  try {
    const updated = await api.cancelBooking(booking.id);
    const swap = (list: PanelBooking[]) => list.map((b) => (b.id === updated.id ? updated : b));
    bookings.value = swap(bookings.value);
    week.value = swap(week.value);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) state.value = 'signed-out';
    else problem.value = text('error.generic');
  } finally {
    busy.value = null;
  }
}

async function logout(): Promise<void> {
  await api.logout().catch(() => undefined);
  me.value = null;
  bookings.value = [];
  week.value = [];
  team.value = null;
  state.value = 'signed-out';
}

function switchLang(): void {
  lang.value = lang.value === 'pl' ? 'en' : 'pl';
}

const otherLang = computed<Lang>(() => (lang.value === 'pl' ? 'en' : 'pl'));
const modeLabel = computed(() =>
  text('mode.change', { mode: text(`mode.${mode.value}` as MessageKey) }),
);
const initial = computed(() => (me.value?.user.name.trim().charAt(0) || '?').toUpperCase());
const roleLabel = computed(() => text(owner.value ? 'team.owner' : 'team.staff'));

onMounted(() => {
  addEventListener('hashchange', onHashChange);
  void load();
});
onBeforeUnmount(() => removeEventListener('hashchange', onHashChange));
</script>

<template>
  <p v-if="state === 'loading'" class="boot muted" role="status">…</p>

  <div v-else-if="state !== 'ready' || !me?.business" class="solo">
    <div class="solo-top">
      <span class="brand"><AppLogo /><span>bookMe</span></span>
      <span class="solo-actions">
        <button type="button" class="icon-button" :aria-label="modeLabel" @click="nextMode">
          <NavIcon :name="mode" />
        </button>
        <button
          type="button"
          class="ghost"
          :lang="otherLang"
          :aria-label="text('lang.switchLabel')"
          @click="switchLang"
        >
          {{ text('lang.switch') }}
        </button>
      </span>
    </div>
    <main class="solo-card card">
      <template v-if="state === 'signed-out'">
        <h1 id="intro-title">{{ text('panel.title') }}</h1>
        <p role="alert" v-if="loginFailed" class="error">{{ text('login.failed') }}</p>
        <p class="muted">{{ text('panel.loginIntro') }}</p>
        <a class="primary" :href="loginUrl">{{ text('panel.login') }}</a>
      </template>
      <template v-else-if="state === 'error'">
        <h1>{{ text('panel.title') }}</h1>
        <p role="alert" class="error">{{ text('error.generic') }}</p>
        <button type="button" class="secondary" @click="load">{{ text('module.retry') }}</button>
      </template>
      <template v-else>
        <h1>{{ text('panel.title') }}</h1>
        <p class="muted">{{ text('panel.noBusiness') }}</p>
        <button type="button" class="secondary" @click="logout">{{ text('panel.logout') }}</button>
      </template>
    </main>
  </div>

  <div v-else class="shell">
    <aside class="side">
      <div class="side-top">
        <a class="brand" href="#dashboard">
          <AppLogo />
          <span class="brand-name">{{ me.business.name }}</span>
        </a>
        <button type="button" class="icon-button" :aria-label="modeLabel" @click="nextMode">
          <NavIcon :name="mode" />
        </button>
      </div>

      <nav class="nav" :aria-label="text('nav.main')">
        <ul>
          <li v-for="item in nav.main" :key="item.id">
            <a
              class="nav-item"
              :href="`#${item.id}`"
              :aria-current="view === item.id ? 'page' : undefined"
            >
              <NavIcon :name="item.icon" />{{ text(item.label) }}
            </a>
          </li>
        </ul>
        <p class="nav-group" aria-hidden="true">{{ text('nav.groupSalon') }}</p>
        <ul>
          <li v-for="item in nav.salon" :key="item.id">
            <a
              class="nav-item"
              :href="`#${item.id}`"
              :aria-current="view === item.id ? 'page' : undefined"
            >
              <NavIcon :name="item.icon" />{{ text(item.label) }}
            </a>
          </li>
        </ul>
        <p class="nav-group" aria-hidden="true">{{ text('nav.groupCatalog') }}</p>
        <ul>
          <li v-for="item in nav.catalog" :key="item.id">
            <a
              class="nav-item"
              :href="`#${item.id}`"
              :aria-current="view === item.id ? 'page' : undefined"
            >
              <NavIcon :name="item.icon" />{{ text(item.label) }}
            </a>
          </li>
        </ul>
      </nav>

      <div class="side-bottom">
        <a class="nav-item" href="/"><NavIcon name="site" />{{ text('nav.openSite') }}</a>
        <button
          type="button"
          class="nav-item"
          :lang="otherLang"
          :aria-label="text('lang.switchLabel')"
          @click="switchLang"
        >
          <NavIcon name="language" />{{ text('lang.switch') }}
        </button>
        <div class="user">
          <span class="avatar" aria-hidden="true">{{ initial }}</span>
          <div class="user-body">
            <p class="user-name">{{ me.user.name }}</p>
            <p class="user-role">{{ roleLabel }}</p>
          </div>
          <button
            type="button"
            class="icon-button"
            :aria-label="text('panel.logout')"
            :title="text('panel.logout')"
            @click="logout"
          >
            <NavIcon name="logout" />
          </button>
        </div>
      </div>
    </aside>

    <main class="main" aria-labelledby="page-title">
      <header class="page-head">
        <div>
          <h1 id="page-title" ref="heading" tabindex="-1">{{ text(titles[view].title) }}</h1>
          <p class="page-sub">{{ text(titles[view].subtitle) }}</p>
        </div>
        <a v-if="view === 'dashboard'" class="primary" href="#agenda">
          <NavIcon name="agenda" />{{ text('nav.agenda') }}
        </a>
      </header>

      <p v-if="!owner && (view === 'dashboard' || view === 'agenda')" class="note">
        {{ text('panel.staffNote') }}
      </p>

      <DashboardView
        v-if="view === 'dashboard'"
        :lang="lang"
        :time-zone="timeZone"
        :summary="summary"
        :truncated="weekTruncated"
        :business="business"
        :reviews="reviews"
        :team="team"
        :owner="owner"
      />

      <section v-else-if="view === 'agenda'" class="agenda">
        <div class="range">
          <button type="button" class="secondary" @click="shift(-days)">
            {{ text('panel.prev') }}
          </button>
          <p class="range-label">
            {{ formatLongDate(from, lang) }} – {{ formatLongDate(addDays(from, days - 1), lang) }}
          </p>
          <button type="button" class="secondary" @click="shift(days)">
            {{ text('panel.next') }}
          </button>
        </div>
        <p v-if="problem" role="alert" class="error">{{ problem }}</p>
        <p v-if="truncated" class="muted">{{ text('panel.truncated') }}</p>
        <p v-if="groups.length === 0" class="card empty">{{ text('panel.empty') }}</p>

        <section
          v-for="group in groups"
          :key="group.day"
          class="card day"
          :aria-label="formatLongDate(group.day, lang)"
        >
          <h2>{{ formatLongDate(group.day, lang) }}</h2>
          <ul class="visits">
            <li
              v-for="booking in group.items"
              :key="booking.id"
              class="visit"
              :data-status="booking.status"
              :data-id="booking.id"
            >
              <p class="visit-time">{{ time(booking.startsAt) }}–{{ time(booking.endsAt) }}</p>
              <div class="visit-body">
                <p class="visit-service">{{ booking.service.name[lang] }}</p>
                <p class="visit-customer">
                  {{ booking.customer.name }}
                  <span class="muted">{{ booking.customer.email }}</span>
                </p>
              </div>
              <p class="status" :data-status="booking.status">
                {{ text(booking.status === 'confirmed' ? 'panel.confirmed' : 'panel.cancelled') }}
              </p>
              <button
                v-if="booking.status === 'confirmed' && new Date(booking.endsAt) > new Date()"
                type="button"
                class="secondary cancel"
                :disabled="busy === booking.id"
                :aria-label="`${text('panel.cancel')}: ${booking.customer.name}, ${time(booking.startsAt)}`"
                @click="cancel(booking)"
              >
                {{ text('panel.cancel') }}
              </button>
            </li>
          </ul>
        </section>
      </section>

      <TeamSection
        v-else-if="view === 'team'"
        :api="api"
        :lang="lang"
        :time-zone="timeZone"
        @signed-out="state = 'signed-out'"
      />

      <ServicesView
        v-else-if="view === 'services'"
        :lang="lang"
        :business="business"
        :loaded="extrasDone"
      />

      <ReviewsView
        v-else
        :lang="lang"
        :time-zone="timeZone"
        :reviews="reviews"
        :loaded="extrasDone"
      />
    </main>
  </div>
</template>
