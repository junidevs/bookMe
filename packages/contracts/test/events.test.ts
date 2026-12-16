import { describe, expect, it, vi } from 'vitest';
import { emit, on, type Service } from '../src/index.ts';
import { demoBusiness } from '../src/demo.ts';

const service = demoBusiness.services[0] as Service;

describe('events', () => {
  it('delivers events and replays the last one to late listeners', async () => {
    const doc = new EventTarget() as unknown as Document;
    const early = vi.fn<(detail: unknown) => void>();
    on('bookme:choice-changed', early, {}, doc);
    emit('bookme:choice-changed', { business: 'fala', service, startsAt: null }, doc);
    expect(early).toHaveBeenCalledOnce();

    const late = vi.fn<(detail: unknown) => void>();
    on('bookme:choice-changed', late, { replay: true }, doc);
    await Promise.resolve();
    expect(late).toHaveBeenCalledWith({ business: 'fala', service, startsAt: null });
  });

  it('filters by business and forgets a cleared slot', async () => {
    const doc = new EventTarget() as unknown as Document;
    emit(
      'bookme:slot-selected',
      { business: 'fala', service, startsAt: 'x', timeZone: 'UTC' },
      doc,
    );
    emit('bookme:slot-cleared', { business: 'fala' }, doc);
    const selected = vi.fn<(detail: unknown) => void>();
    on('bookme:slot-selected', selected, { replay: true }, doc);
    const other = vi.fn<(detail: unknown) => void>();
    on('bookme:slot-cleared', other, { replay: true, business: 'other' }, doc);
    await Promise.resolve();
    expect(selected).not.toHaveBeenCalled();
    expect(other).not.toHaveBeenCalled();
  });
});
