<script setup lang="ts">
defineProps<{ title?: string }>()
</script>

<template>
  <view class="qc-panel">
    <view v-if="title" class="panel-title">
      {{ title }}
    </view>
    <slot />
  </view>
</template>

<style scoped lang="scss">
.qc-panel {
  padding: 12px;
  margin-bottom: 12px;
  border: 1px solid var(--wot-border-color, #e4ebf0);
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
}

.panel-title {
  margin-bottom: 8px;
  color: var(--wot-text-main, #17324d);
  font-size: 15px;
  font-weight: 700;
}
</style>
