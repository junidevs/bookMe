'use client';
import { useEffect, useState } from 'react';
import {
  createClient,
  localDate,
  on,
  type Business,
  type NextSlotsResponse,
} from '@bookme/contracts';
import { formatPrice, formatTime, formatWeekday, t, type Lang } from '@bookme/i18n';
import { ServiceIcon } from './ServiceIcon.tsx';
import { highlightStation, requestChoice, stationOf } from './events.ts';

const dayLabel = (iso: string, timeZone: string, lang: Lang): string => {
  const date = localDate(new Date(iso), timeZone);
  return `${formatWeekday(date, lang)} ${Number(date.slice(8, 10))}.${date.slice(5, 7)}`;
};

/** The three nearest free slots of every service. A click puts the slot into the card. */
export function NextSlots({
  business,
  lang,
  initial,
}: {
  business: Business;
  lang: Lang;
  initial: NextSlotsResponse | null;
}) {
  const [data, setData] = useState(initial);

  useEffect(() => {
    const api = createClient();
    const refresh = (): void => {
      api.getNextSlots(business.slug, 3).then(setData, () => {});
    };
    if (!initial) refresh();
    return on('bookme:booking-created', refresh, { business: business.slug });
  }, [business.slug, initial]);

  const tz = business.timeZone;
  return (
    <section className="next-slots" aria-labelledby="next-slots-title">
      <h2 id="next-slots-title">{t(lang, 'page.nextSlots')}</h2>
      <ul className="next-list">
        {business.services.map((service) => {
          const slots = data?.services.find((s) => s.serviceId === service.id)?.slots ?? [];
          return (
            <li
              key={service.id}
              className="next-service"
              data-service={service.id}
              onPointerEnter={() => highlightStation(stationOf(business.services, service.id))}
              onPointerLeave={() => highlightStation(-1)}
              onFocus={() => highlightStation(stationOf(business.services, service.id))}
              onBlur={() => highlightStation(-1)}
            >
              <div className="next-head">
                <ServiceIcon icon={service.icon} />
                <span className="next-name">{service.name[lang]}</span>
                <span className="next-price">
                  {formatPrice(service.priceMinor, service.currency, lang)}
                </span>
              </div>
              {slots.length === 0 ? (
                <p className="muted">{t(lang, 'page.noNextSlots')}</p>
              ) : (
                <ul className="next-times">
                  {slots.map((slot) => (
                    <li key={slot.startsAt}>
                      <button
                        type="button"
                        className="pill"
                        data-starts-at={slot.startsAt}
                        onClick={() => requestChoice(business.slug, service.id, slot.startsAt)}
                      >
                        <span className="pill-day">{dayLabel(slot.startsAt, tz, lang)}</span>
                        <span className="pill-time">{formatTime(slot.startsAt, tz, lang)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
