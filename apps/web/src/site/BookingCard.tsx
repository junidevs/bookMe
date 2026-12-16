'use client';
import { useEffect, useState } from 'react';
import { on } from '@bookme/contracts';
import type { Lang } from '@bookme/i18n';

type Step = 'slot' | 'details' | 'done';

/**
 * The three steps of the card in one place. The calendar and the form stay separate widgets; the
 * page only shows the right one, following their events.
 */
export function BookingCard({
  business,
  lang,
  title,
}: {
  business: string;
  lang: Lang;
  title: string;
}) {
  const [step, setStep] = useState<Step>('slot');

  useEffect(() => {
    const stop = new AbortController();
    const options = { business, signal: stop.signal };
    on('bookme:slot-selected', () => setStep('details'), { ...options, replay: true });
    on('bookme:slot-cleared', () => setStep('slot'), options);
    on('bookme:booking-created', () => setStep('done'), options);
    return () => stop.abort();
  }, [business]);

  return (
    <div className="card" id="booking" data-step={step}>
      <h1 id="booking-title" className="card-title" hidden={step === 'done'}>
        {title}
      </h1>
      <bookme-calendar
        business={business}
        suppressHydrationWarning
        lang={lang}
        loading="eager"
        hidden={step !== 'slot'}
      />
      <bookme-booking-form
        suppressHydrationWarning
        business={business}
        lang={lang}
        loading="eager"
        hidden={step === 'slot'}
      />
    </div>
  );
}
