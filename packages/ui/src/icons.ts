/** Service icons: 24×24, no fill, 1.7 stroke in the text colour, round ends. */
export const serviceIcons = {
  haircut:
    'M9 6a3 3 0 1 1-6 0a3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12',
  colouring: 'M3 12h18a9 8.5 0 0 1-18 0zM13 12l4.6-8.6l2.4 1.3L16 12',
  blowDry: 'M9 4h7l5 2v6l-5 2H9a5 5 0 0 1 0-10zM9.5 14l1.3 6.5h3.7L13.2 14M9 9h.01',
} as const;

export const uiIcons = {
  chevronLeft: 'M15 5l-7 7l7 7',
  chevronRight: 'M9 5l7 7l-7 7',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  calendar: 'M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4',
  star: 'M12 3.5l2.6 5.4l5.9.8l-4.3 4.1l1 5.8L12 16.8l-5.2 2.8l1-5.8l-4.3-4.1l5.9-.8z',
} as const;

export type IconName = keyof typeof serviceIcons | keyof typeof uiIcons;

export function iconPath(name: IconName): string {
  return name in serviceIcons
    ? serviceIcons[name as keyof typeof serviceIcons]
    : uiIcons[name as keyof typeof uiIcons];
}
