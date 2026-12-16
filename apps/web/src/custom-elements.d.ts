import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type Widget = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
  business: string;
  api?: string;
  loading?: 'eager' | 'lazy';
};

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'bookme-calendar': Widget;
      'bookme-booking-form': Widget;
      'bookme-reviews': Widget;
    }
  }
}
