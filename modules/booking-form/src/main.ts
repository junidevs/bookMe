import { defineWidget } from '@bookme/widget-kit';
import { formStyles } from './form.styles.ts';
import { mountForm } from './mount.ts';

defineWidget({
  name: 'booking-form',
  tag: 'bookme-booking-form',
  version: __BOOKME_VERSION__,
  styles: formStyles,
  mount: mountForm,
});
