'use client';
import { emit, lastEvent } from '@bookme/contracts';

/**
 * Which station the customer points at on the page (a service in the list, a pin), or -1. Only
 * this page uses it, so it is a plain callback list, not a public event.
 */
const highlightListeners = new Set<(station: number) => void>();

export function highlightStation(station: number): void {
  for (const listener of highlightListeners) listener(station);
}

export function onHighlight(listener: (station: number) => void): () => void {
  highlightListeners.add(listener);
  return () => highlightListeners.delete(listener);
}

/** The station of a service: its place among the first three; any other service uses the first. */
export function stationOf(services: readonly { id: string }[], serviceId: string): number {
  const index = services.findIndex((s) => s.id === serviceId);
  return index >= 0 && index < 3 ? index : 0;
}

/**
 * Puts a service, and optionally a slot, into the booking card: back to the calendar step if the
 * customer was already filling in the form, then scroll the card into view.
 */
export function requestChoice(business: string, serviceId: string, startsAt?: string): void {
  if (lastEvent('bookme:slot-selected')?.business === business)
    emit('bookme:slot-cleared', { business });
  emit('bookme:choice-requested', { business, serviceId, ...(startsAt ? { startsAt } : {}) });
  const card = document.getElementById('booking');
  if (!card) return;
  if (!outOfView(card)) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  // WebKit drops a smooth scroll when the layout changes under it, and the calendar changes its
  // height as soon as it shows the requested slot. If the card is still away, jump there.
  if (!reduce) setTimeout(() => outOfView(card) && card.scrollIntoView({ block: 'start' }), 800);
}

function outOfView(card: HTMLElement): boolean {
  const { top } = card.getBoundingClientRect();
  return top < 0 || top > window.innerHeight * 0.5;
}
