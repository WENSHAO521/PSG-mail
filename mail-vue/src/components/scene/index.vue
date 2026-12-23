<template>
  <!-- A small view of the panorama for empty screens. The land is the same in
       every one; what is happening in it says which screen it is. -->
  <svg class="scene" viewBox="0 0 240 112" aria-hidden="true" focusable="false">
    <defs>
      <clipPath :id="uid"><rect width="240" height="112" rx="16" /></clipPath>
      <linearGradient :id="uid + 's'" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--sky-top)" />
        <stop offset="1" stop-color="var(--sky-low)" />
      </linearGradient>
    </defs>
    <g :clip-path="`url(#${uid})`">
      <rect width="240" height="112" :fill="`url(#${uid}s)`" />

      <!-- In the sky, behind the ridges -->
      <circle v-if="name === 'inbox'" cx="150" cy="70" r="20" fill="var(--orb)" />
      <g v-else-if="name === 'scheduled'">
        <path d="M34 84A88 74 0 0 1 206 84" fill="none" stroke="var(--ridge-4)" stroke-width="1.5" stroke-dasharray="2 6" stroke-linecap="round" />
        <circle cx="62" cy="38" r="5" fill="none" stroke="var(--ridge-4)" stroke-width="1.5" />
        <circle cx="164" cy="28" r="12" fill="var(--orb)" />
      </g>
      <path v-else-if="name === 'snoozed'" d="M156 18a19 19 0 1 0 15 31a16 16 0 0 1-15-31z" fill="var(--orb)" />
      <path v-else-if="name === 'star'" fill="var(--blossom-3)" stroke="var(--blossom-3)" stroke-width="4" stroke-linejoin="round"
            d="M128 17l6.2 12.6 13.9 2-10 9.8 2.3 13.8L128 48.700l-12.4 6.5 2.3-13.8-10-9.8 13.9-2z" />
      <g v-else-if="name === 'error'">
        <path d="M100 48a14 14 0 0 1 3-27.600a20 20 0 0 1 38-1a15 15 0 0 1 6 28.600z" fill="var(--ridge-3)" />
        <path d="M126 50l-9 16h9l-5 15 16-20h-9l6-11z" fill="var(--orb)" />
      </g>

      <!-- The land -->
      <path v-if="name !== 'draft'" d="M-4 74C18 58 32 50 48 58C66 67 76 46 98 44C120 42 130 66 152 60C176 54 190 34 212 40C226 44 236 52 244 56V112H-4Z" fill="var(--ridge-1)" />
      <path v-else d="M-4 74C18 58 32 50 48 58C66 67 76 46 98 44C120 42 130 66 152 60C176 54 190 34 212 40C226 44 236 52 244 56" fill="none" stroke="var(--ridge-3)" stroke-width="1.5" stroke-dasharray="5 5" stroke-linecap="round" />
      <path d="M-4 88C24 76 44 72 70 80C98 88 122 74 150 74C182 74 206 66 244 74V112H-4Z" fill="var(--ridge-2)" />

      <!-- Between the ridges and the near hill -->
      <g v-if="name === 'spam'" fill="var(--sky-low)" opacity=".92">
        <rect x="-10" y="50" width="120" height="9" rx="4.5" /><rect x="70" y="64" width="190" height="10" rx="5" />
        <rect x="-10" y="78" width="150" height="10" rx="5" /><rect x="130" y="38" width="90" height="8" rx="4" />
      </g>
      <g v-else-if="name === 'send'">
        <path d="M22 84C58 88 74 60 104 62C124 63 126 48 146 42" fill="none" stroke="var(--ridge-4)" stroke-width="1.5" stroke-dasharray="2 6" stroke-linecap="round" />
        <path d="M150 42L198 18L180 58L169 47Z" fill="var(--paper)" /><path d="M169 47L198 18L172 60Z" fill="var(--ridge-3)" />
      </g>
      <g v-else-if="name === 'archive'">
        <path d="M108 66h40v26h-40z" fill="var(--paper)" /><path d="M102 68l26-22 26 22z" fill="var(--ridge-4)" />
        <path d="M122 76h12v16h-12z" fill="var(--blossom-3)" />
      </g>
      <g v-else-if="name === 'rules'">
        <path d="M122 34v60" stroke="var(--bark)" stroke-width="4" stroke-linecap="round" />
        <path d="M112 38h34l8 7-8 7h-34z" fill="var(--paper)" /><path d="M134 58h-32l-8 7 8 7h32z" fill="var(--blossom-2)" />
      </g>
      <g v-else-if="name === 'label'">
        <path d="M118 30v64" stroke="var(--bark)" stroke-width="3" stroke-linecap="round" />
        <path d="M119 31c14-7 22 7 38 0v24c-16 7-24-7-38 0z" fill="var(--blossom-3)" />
      </g>
      <g v-else-if="name === 'groups'" fill="var(--ridge-4)">
        <path d="M88 94l12-34 12 34zM112 96l15-46 15 46zM142 94l11-30 11 30z" />
      </g>
      <g v-else-if="name === 'templates'">
        <g v-for="x in [80, 120, 160]" :key="x" :transform="`translate(${x} 94)`">
          <path d="M0 0v-22" stroke="var(--bark)" stroke-width="3" stroke-linecap="round" />
          <circle cy="-28" r="13" fill="var(--blossom-2)" /><circle cx="-4" cy="-32" r="6" fill="var(--blossom-1)" />
        </g>
      </g>

      <path d="M-4 100C40 88 90 92 128 95C170 98 206 90 244 92V112H-4Z" fill="var(--ridge-3)" />

      <!-- In front -->
      <g v-if="name === 'trash'" fill="var(--blossom-2)">
        <path v-for="(p, i) in PETALS" :key="i" d="M0 0q6-8 12 0q-6 6-12 0" :transform="`translate(${p[0]} ${p[1]}) rotate(${p[2]})`" />
      </g>
      <g v-else-if="name === 'search'">
        <circle cx="122" cy="50" r="25" fill="var(--sky-top)" />
        <path d="M98 58c12-10 20-12 28-5s12 3 20-6a25 25 0 0 1-48 11z" fill="var(--ridge-3)" />
        <circle cx="122" cy="50" r="25" fill="none" stroke="var(--paper)" stroke-width="5" />
        <path d="M141 69l18 18" stroke="var(--paper)" stroke-width="7" stroke-linecap="round" />
      </g>
      <g v-if="name === 'inbox' || name === 'draft'" transform="translate(62 96)">
        <path d="M0 0C1-10-1-16 0-24" fill="none" stroke="var(--bark)" stroke-width="3" stroke-linecap="round" />
        <circle cx="-9" cy="-30" r="10" fill="var(--blossom-3)" /><circle cx="9" cy="-29" r="11" fill="var(--blossom-3)" />
        <circle cy="-37" r="12" fill="var(--blossom-2)" /><circle cx="-6" cy="-39" r="5" fill="var(--blossom-1)" />
      </g>
    </g>
  </svg>
</template>

<script setup>
import { useId } from 'vue'

// inbox star send draft scheduled archive snoozed spam trash label search
// rules groups templates error
defineProps({ name: { type: String, default: 'inbox' } })

const uid = 'scene' + useId()
const PETALS = [[60, 34, 20], [98, 58, -30], [132, 28, 50], [156, 66, 10], [186, 44, -20], [76, 90, 0], [112, 96, 12], [148, 92, -14], [170, 98, 8]]
</script>

<style scoped>
.scene { width: 240px; max-width: 100%; height: auto; flex-shrink: 0; }

/* On a dark sheet the night colours sink into the surface, so the small
   views are lit a step brighter than the big one. */
html.dark .scene {
  --sky-top: #2A3563;
  --sky-low: #58609A;
  --ridge-1: #48548C;
  --ridge-2: #3A4678;
  --ridge-3: #2F3A68;
  --ridge-4: #1D2649;
}
</style>
