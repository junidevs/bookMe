/** Demo data of the example salon. Used by the seed and by the mock API. */
import type { Business, Review } from './schemas.ts';

export const demoBusiness = {
  slug: 'fala',
  name: 'Studio Fala',
  timeZone: 'Europe/Warsaw',
  openingHours: [1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens: '09:00', closes: '17:00' })),
  services: [
    {
      id: '6b1f8a52-1d0e-4c7a-9a43-0c2f6d6b1a01',
      name: { pl: 'Strzyżenie', en: 'Haircut' },
      icon: 'haircut',
      durationMinutes: 45,
      priceMinor: 12000,
      currency: 'PLN',
    },
    {
      id: '6b1f8a52-1d0e-4c7a-9a43-0c2f6d6b1a02',
      name: { pl: 'Koloryzacja', en: 'Colouring' },
      icon: 'colouring',
      durationMinutes: 120,
      priceMinor: 32000,
      currency: 'PLN',
    },
    {
      id: '6b1f8a52-1d0e-4c7a-9a43-0c2f6d6b1a03',
      name: { pl: 'Modelowanie', en: 'Blow-dry' },
      icon: 'blowDry',
      durationMinutes: 30,
      priceMinor: 8000,
      currency: 'PLN',
    },
  ],
} as const satisfies Business;

export const demoReviews = [
  {
    id: '8c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e01',
    author: 'Ola',
    rating: 5,
    text: 'Kolor dokładnie taki, jak chciałam.',
    createdAt: '2026-11-28T15:20:00.000Z',
  },
  {
    id: '8c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e02',
    author: 'Marek',
    rating: 4,
    text: 'Szybko i porządnie, tylko kawa mogłaby być lepsza.',
    createdAt: '2026-11-21T11:05:00.000Z',
  },
  {
    id: '8c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e03',
    author: 'Kasia',
    rating: 5,
    text: 'Najlepsze strzyżenie od lat. Wrócę na pewno.',
    createdAt: '2026-11-14T09:40:00.000Z',
  },
  {
    id: '8c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e04',
    author: 'Tomek',
    rating: 4,
    text: 'Miła obsługa, modelowanie trzymało się cały dzień.',
    createdAt: '2026-11-02T16:30:00.000Z',
  },
] as const satisfies readonly Review[];
