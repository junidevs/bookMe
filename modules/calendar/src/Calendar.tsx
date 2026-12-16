import {
  addDays,
  emit,
  hoursOn,
  localDate,
  on,
  type ApiClient,
  type Business,
  type Service,
  type Slot,
} from '@bookme/contracts';
import { formatDuration, formatPrice, formatTime, formatWeekday, t, type Lang } from '@bookme/i18n';
import {
  For,
  Show,
  batch,
  createEffect,
  createMemo,
  createSignal,
  on as track,
  onCleanup,
} from 'solid-js';

export interface CalendarProps {
  business: Business;
  slug: string;
  lang: Lang;
  api: ApiClient;
  fail(error: unknown): void;
  now?: () => Date;
}

const dayNumber = (d: string) => String(Number(d.slice(8, 10)));

/** Service, day and hour in one card. The slider stops only on free slots. */
export function Calendar(props: CalendarProps) {
  const now = () => (props.now ?? (() => new Date()))();
  const tz = props.business.timeZone;
  const today = localDate(now(), tz);
  const firstOpen = (from: string): string => {
    for (let d = 0; d < 14; d++) {
      const date = addDays(from, d);
      if (hoursOn(props.business.openingHours, date)) return date;
    }
    return from;
  };

  const [serviceId, setServiceId] = createSignal(props.business.services[0]?.id ?? '');
  const [weekStart, setWeekStart] = createSignal(today);
  const [date, setDate] = createSignal(firstOpen(today));
  /** Slots with the service and day they were fetched for, so a change never shows stale ones. */
  const [loaded, setLoaded] = createSignal<{
    serviceId: string;
    date: string;
    slots: Slot[];
  } | null>(null);
  const slots = createMemo(() => {
    const l = loaded();
    return l && l.serviceId === serviceId() && l.date === date() ? l.slots : null;
  });
  const [index, setIndex] = createSignal(0);
  /** A slot asked for from outside, picked once its day has loaded. */
  let wanted: string | null = null;
  /**
   * True while the calendar picked the day itself (on start, or a new service before the customer
   * chose a day). Then a day without free slots moves on to the first day that has one. A day the
   * customer picked stays, even when it is full.
   */
  let autoDay = true;
  let request = 0;

  const service = createMemo<Service | undefined>(() =>
    props.business.services.find((s) => s.id === serviceId()),
  );
  const free = createMemo(() => (slots() ?? []).filter((s) => s.free));
  const current = createMemo(() => free()[Math.min(index(), free().length - 1)] ?? null);
  const days = createMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart(), i)));

  async function load(): Promise<void> {
    const id = serviceId();
    const day = date();
    const mine = ++request;
    try {
      const response = await props.api.getSlots(props.slug, { serviceId: id, date: day });
      if (mine !== request) return;
      const list = response.slots;
      const freeList = list.filter((s) => s.free);
      if (autoDay && !wanted && freeList.length === 0) {
        const next = await firstFreeDay(id);
        if (mine !== request) return;
        if (next && next !== day) {
          showDay(next);
          return;
        }
      }
      const target = wanted ? freeList.findIndex((s) => s.startsAt === wanted) : -1;
      wanted = null;
      batch(() => {
        setLoaded({ serviceId: id, date: day, slots: list });
        setIndex(target >= 0 ? target : 0);
      });
    } catch (error) {
      if (mine === request) props.fail(error);
    }
  }

  /** The day of the nearest free slot of a service, or null. Never fails the widget. */
  async function firstFreeDay(id: string): Promise<string | null> {
    try {
      const next = await props.api.getNextSlots(props.slug, 1);
      const startsAt = next.services.find((s) => s.serviceId === id)?.slots[0]?.startsAt;
      return startsAt ? localDate(new Date(startsAt), tz) : null;
    } catch {
      return null;
    }
  }

  function showDay(day: string): void {
    batch(() => {
      if (day < weekStart() || day > addDays(weekStart(), 6)) setWeekStart(day);
      setDate(day);
    });
  }

  createEffect(track([serviceId, date], () => void load()));

  // Every change of service, day or hour goes out; the 3D scene follows it.
  createEffect(() => {
    const s = service();
    if (!s || slots() === null) return;
    emit('bookme:choice-changed', {
      business: props.slug,
      service: s,
      startsAt: current()?.startsAt ?? null,
    });
  });

  const offRequest = on(
    'bookme:choice-requested',
    (detail) => {
      if (!props.business.services.some((s) => s.id === detail.serviceId)) return;
      setServiceId(detail.serviceId);
      if (detail.startsAt) {
        const day = localDate(new Date(detail.startsAt), tz);
        wanted = detail.startsAt;
        autoDay = false;
        if (day === date()) void load();
        else showDay(day);
      }
    },
    { replay: true, business: props.slug },
  );
  const offCreated = on('bookme:booking-created', () => void load(), { business: props.slug });
  onCleanup(() => {
    offRequest();
    offCreated();
  });

  function moveWeek(direction: 1 | -1): void {
    const next = addDays(weekStart(), direction * 7);
    const start = next < today ? today : next;
    autoDay = false;
    setWeekStart(start);
    setDate(firstOpen(start));
  }

  function confirm(): void {
    const s = service();
    const slot = current();
    if (!s || !slot) return;
    emit('bookme:slot-selected', {
      business: props.slug,
      service: s,
      startsAt: slot.startsAt,
      timeZone: tz,
    });
  }

  const time = (iso: string) => formatTime(iso, tz, props.lang);

  return (
    <div class="calendar">
      <fieldset class="services">
        <legend class="visually-hidden">{t(props.lang, 'calendar.services')}</legend>
        <For each={props.business.services}>
          {(s) => (
            <bookme-tile
              icon={s.icon}
              attr:selected={serviceId() === s.id ? '' : undefined}
              data-service={s.id}
              on:click={() => setServiceId(s.id)}
            >
              {s.name[props.lang]}
            </bookme-tile>
          )}
        </For>
      </fieldset>

      <div class="week" role="group" aria-label={t(props.lang, 'calendar.days')}>
        <button
          type="button"
          class="arrow"
          aria-label={t(props.lang, 'calendar.prevWeek')}
          disabled={weekStart() <= today}
          on:click={() => moveWeek(-1)}
        >
          <bookme-icon name="chevronLeft" />
        </button>
        <div class="days">
          <For each={days()}>
            {(d) => {
              const closed = !hoursOn(props.business.openingHours, d);
              return (
                <button
                  type="button"
                  class="day"
                  classList={{ selected: d === date(), closed }}
                  disabled={closed}
                  aria-pressed={d === date()}
                  aria-label={
                    closed
                      ? `${formatWeekday(d, props.lang, 'long')} ${dayNumber(d)}, ${t(props.lang, 'calendar.closed')}`
                      : undefined
                  }
                  data-date={d}
                  on:click={() => {
                    autoDay = false;
                    setDate(d);
                  }}
                >
                  <span class="weekday">{formatWeekday(d, props.lang)}</span>
                  <span class="number">{dayNumber(d)}</span>
                </button>
              );
            }}
          </For>
        </div>
        <button
          type="button"
          class="arrow"
          aria-label={t(props.lang, 'calendar.nextWeek')}
          on:click={() => moveWeek(1)}
        >
          <bookme-icon name="chevronRight" />
        </button>
      </div>

      <div class="time" aria-live="polite">
        <Show
          when={slots() !== null}
          fallback={<p class="muted">{t(props.lang, 'calendar.loading')}</p>}
        >
          <Show
            when={current()}
            fallback={<p class="muted">{t(props.lang, 'calendar.noSlots')}</p>}
          >
            {(slot) => (
              <div class="readout">
                <span class="hour" data-testid="hour">
                  {time(slot().startsAt)}
                </span>
                <span class="summary">
                  {t(props.lang, 'calendar.summary', {
                    duration: formatDuration(service()?.durationMinutes ?? 0, props.lang),
                    price: formatPrice(
                      service()?.priceMinor ?? 0,
                      service()?.currency ?? 'PLN',
                      props.lang,
                    ),
                  })}
                </span>
              </div>
            )}
          </Show>
        </Show>
      </div>

      <Show when={free().length > 0}>
        <div class="slider">
          <input
            type="range"
            min="0"
            max={Math.max(0, free().length - 1)}
            step="1"
            value={index()}
            aria-label={t(props.lang, 'calendar.slider')}
            aria-valuetext={current() ? time(current()!.startsAt) : ''}
            disabled={free().length < 2}
            on:input={(e) => setIndex(Number(e.currentTarget.value))}
          />
          <div class="ends muted">
            <span>{time(free()[0]!.startsAt)}</span>
            <span>{time(free()[free().length - 1]!.startsAt)}</span>
          </div>
        </div>
      </Show>

      <bookme-button
        variant="primary"
        attr:disabled={current() ? undefined : ''}
        on:click={confirm}
      >
        {t(props.lang, 'calendar.next')}
      </bookme-button>
    </div>
  );
}
