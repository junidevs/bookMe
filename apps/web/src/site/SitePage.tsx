import { t, type Lang } from '@bookme/i18n';
import { BookingCard } from './BookingCard.tsx';
import { Logo } from './Logo.tsx';
import { NextSlots } from './NextSlots.tsx';
import { SalonModel } from './SalonModel.tsx';
import { SceneHost } from './SceneHost.tsx';
import { Strip } from './Strip.tsx';
import { loadPage } from './data.ts';

export async function SitePage({ lang }: { lang: Lang }) {
  const { slug, business, reviews, nextSlots } = await loadPage();
  const name = business?.name ?? 'Studio Fala';
  const other: Lang = lang === 'pl' ? 'en' : 'pl';
  return (
    <>
      <a className="skip" href="#booking">
        {t(lang, 'page.skip')}
      </a>
      <header className="top">
        <a className="brand" href={lang === 'pl' ? '/' : '/en'}>
          <Logo />
          <span>{name}</span>
        </a>
        <a
          className="lang-switch"
          href={other === 'pl' ? '/' : '/en'}
          hrefLang={other}
          lang={other}
          aria-label={t(lang, 'lang.switchLabel')}
        >
          {t(lang, 'lang.switch')}
        </a>
      </header>
      <main>
        <section className="hero" aria-labelledby="booking-title">
          <SceneHost
            business={business}
            lang={lang}
            label={t(lang, 'page.sceneLabel', { business: name })}
          />
          <BookingCard
            business={slug}
            lang={lang}
            title={t(lang, 'card.title', { business: name })}
          />
        </section>
        {business ? <Strip business={business} reviews={reviews} lang={lang} /> : null}
        <div className="explore">
          {business ? <NextSlots business={business} lang={lang} initial={nextSlots} /> : null}
          <div className="explore-side">
            {business ? <SalonModel business={business} lang={lang} /> : null}
            <section className="reviews" aria-label={t(lang, 'reviews.title')}>
              <bookme-reviews business={slug} suppressHydrationWarning lang={lang} />
            </section>
          </div>
        </div>
      </main>
      <footer className="foot muted">{t(lang, 'page.footer')}</footer>
    </>
  );
}
