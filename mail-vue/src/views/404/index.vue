<template>
  <div class="box-404">
    <Panorama />
    <div class="box-404-text">
      <h1 class="psg-display">{{ $t('error404') }}</h1>
      <el-button type="primary" @click="router.replace({ name: 'layout' })">{{ $t('home') }}</el-button>
    </div>
  </div>
</template>

<script setup>
import router from '@/router/index.js'
import Panorama from '@/components/panorama/index.vue'
</script>

<style scoped>
.box-404 { position: relative; height: 100%; }

.box-404-text {
  position: relative;
  z-index: 1;
  padding: 24vh 24px 0;
  text-align: center;
}

.box-404-text h1 { margin: 0 0 24px; font-size: 28px; line-height: 1.3; }
</style>
