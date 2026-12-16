<script setup lang="ts">
const heights = [10, 16, 22, 24, 20, 14, 10];
</script>

<template>
  <svg class="logo" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">
    <rect
      v-for="(h, i) in heights"
      :key="i"
      :x="1.5 + i * 3.8"
      :y="14 - h / 2"
      width="2.2"
      :height="h"
      rx="1.1"
    />
  </svg>
</template>
