import { mount, unmount } from 'svelte';
import { defineWidget } from '@bookme/widget-kit';
import Reviews from './Reviews.svelte';
import styles from './reviews.css?inline';

defineWidget({
  name: 'reviews',
  tag: 'bookme-reviews',
  version: __BOOKME_VERSION__,
  styles,
  async mount({ container, business, lang, api }) {
    const data = await api.getReviews(business);
    const app = mount(Reviews, { target: container, props: { data, lang } });
    return () => void unmount(app);
  },
});
