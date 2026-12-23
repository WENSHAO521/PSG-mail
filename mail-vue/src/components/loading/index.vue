<template>
  <Icon icon="psg:loading" :width="size" :height="size" class="loading-petals" aria-hidden="true" />
</template>

<script setup>
import { Icon } from '@iconify/vue'

defineProps({ size: { type: Number, default: 30 } })
</script>

<style scoped>
.loading-petals { color: var(--psg-primary); }
</style>
