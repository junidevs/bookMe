/**
 * Events between modules and the page. They travel on `document`, so modules never import each
 * other. Every module bundles its own copy of this file, so shared state lives on `document`
 * under a global symbol. Public contract: events may be added, never removed or changed.
 */
import type { Booking, Service } from './schemas.ts';

export interface BookingEventMap {
  /** Every change of service, day or hour in the calendar. The 3D scene follows it. */
  'bookme:choice-changed': { business: string; service: Service; startsAt: string | null };
  /** The page asks the calendar to show a service or a slot, e.g. after a click on a pin. */
  'bookme:choice-requested': { business: string; serviceId: string; startsAt?: string };
  /** The customer confirmed the slot. */
  'bookme:slot-selected': {
    business: string;
    service: Service;
    startsAt: string;
    timeZone: string;
  };
  /** The confirmed slot no longer stands. */
  'bookme:slot-cleared': { business: string };
  'bookme:booking-created': { business: string; booking: Booking };
  'bookme:module-error': { module: string; version?: string; error: unknown };
}

export type BookingEventName = keyof BookingEventMap;

/** Events whose last value a module loaded later still receives. */
const replayable = new Set<BookingEventName>([
  'bookme:choice-changed',
  'bookme:choice-requested',
  'bookme:slot-selected',
  'bookme:slot-cleared',
  'bookme:booking-created',
]);

const lastKey = Symbol.for('bookme.events.last');

type LastEvents = Map<BookingEventName, unknown>;

function lastEvents(target: Document): LastEvents {
  const holder = target as unknown as Record<symbol, LastEvents | undefined>;
  let map = holder[lastKey];
  if (!map) {
    map = new Map();
    Object.defineProperty(target, lastKey, { value: map });
  }
  return map;
}

export function emit<K extends BookingEventName>(
  name: K,
  detail: BookingEventMap[K],
  target: Document = document,
): void {
  if (replayable.has(name)) {
    const last = lastEvents(target);
    last.set(name, detail);
    // A cleared slot cancels the selection it clears.
    if (name === 'bookme:slot-cleared') last.delete('bookme:slot-selected');
    if (name === 'bookme:slot-selected') last.delete('bookme:slot-cleared');
  }
  target.dispatchEvent(new CustomEvent(name, { detail }));
}

export interface ListenOptions {
  /** Also deliver the last event of this name sent before the listener was added. */
  replay?: boolean;
  /** Only events of this business. */
  business?: string;
  signal?: AbortSignal;
}

/** Listens to an event; returns a function that stops listening. */
export function on<K extends BookingEventName>(
  name: K,
  handler: (detail: BookingEventMap[K]) => void,
  options: ListenOptions = {},
  target: Document = document,
): () => void {
  const matches = (detail: BookingEventMap[K]): boolean =>
    options.business === undefined ||
    !('business' in detail) ||
    (detail as { business: string }).business === options.business;
  const listener = (event: Event): void => {
    const detail = (event as CustomEvent<BookingEventMap[K]>).detail;
    if (matches(detail)) handler(detail);
  };
  target.addEventListener(name, listener, { signal: options.signal });
  if (options.replay) {
    const last = lastEvents(target).get(name) as BookingEventMap[K] | undefined;
    if (last !== undefined && matches(last)) queueMicrotask(() => handler(last));
  }
  return () => target.removeEventListener(name, listener);
}

/** The last event of a name, if any. */
export function lastEvent<K extends BookingEventName>(
  name: K,
  target: Document = document,
): BookingEventMap[K] | undefined {
  return lastEvents(target).get(name) as BookingEventMap[K] | undefined;
}

declare global {
  interface DocumentEventMap {
    'bookme:choice-changed': CustomEvent<BookingEventMap['bookme:choice-changed']>;
    'bookme:choice-requested': CustomEvent<BookingEventMap['bookme:choice-requested']>;
    'bookme:slot-selected': CustomEvent<BookingEventMap['bookme:slot-selected']>;
    'bookme:slot-cleared': CustomEvent<BookingEventMap['bookme:slot-cleared']>;
    'bookme:booking-created': CustomEvent<BookingEventMap['bookme:booking-created']>;
    'bookme:module-error': CustomEvent<BookingEventMap['bookme:module-error']>;
  }
}
