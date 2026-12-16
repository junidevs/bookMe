import type { JSX } from 'solid-js';

type CustomElementProps = JSX.HTMLAttributes<HTMLElement> &
  Record<`attr:${string}`, string | undefined>;

declare module 'solid-js' {
  namespace JSX {
    interface IntrinsicElements {
      'bookme-tile': CustomElementProps & { icon?: string };
      'bookme-icon': CustomElementProps & { name?: string };
      'bookme-button': CustomElementProps & { variant?: string };
    }
  }
}
