<script setup lang="ts">
import { serviceIcons } from '@bookme/ui/icons';

/** Line icons of the panel: 24 × 24, no fill, round ends, in the colour of the text. */
const paths = {
  dashboard: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  agenda: 'M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4M8 14h3M8 17h6',
  team: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15.5 4.3a3.5 3.5 0 0 1 0 6.4M17.5 14.3c2 .8 3.5 2.9 3.5 5.7',
  services: serviceIcons.haircut,
  reviews: 'M12 3.5l2.6 5.4l5.9.8l-4.3 4.1l1 5.8L12 16.8l-5.2 2.8l1-5.8l-4.3-4.1l5.9-.8z',
  site: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  system: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 3v18M12 7.5h5.5M12 12h8.5M12 16.5h5.5',
  light:
    'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  dark: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4l4-4M6 12h10',
  language:
    'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM3 12h18M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3z',
  arrow: 'M5 12h14M13 6l6 6l-6 6',
} as const;

export type NavIconName = keyof typeof paths;

defineProps<{ name: NavIconName }>();
</script>

<template>
  <svg class="icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>
