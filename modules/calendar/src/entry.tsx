import { render } from 'solid-js/web';
import { defineWidget } from '@bookme/widget-kit';
import { Calendar } from './Calendar.tsx';
import styles from './calendar.css?inline';

defineWidget({
  name: 'calendar',
  tag: 'bookme-calendar',
  version: __BOOKME_VERSION__,
  styles,
  async mount({ container, business, lang, api, fail }) {
    const data = await api.getBusiness(business);
    return render(
      () => <Calendar business={data} slug={business} lang={lang} api={api} fail={fail} />,
      container,
    );
  },
});
