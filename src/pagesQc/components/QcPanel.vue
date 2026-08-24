<script setup lang="ts">
defineProps<{
  title?: string
}>()
</script>

<template>
  <view class="qc-panel">
    <view v-if="title" class="qc-panel__title">
      {{ title }}
    </view>
    <slot />
  </view>
</template>

<style scoped lang="scss">
.qc-panel {
  margin-bottom: 12px;
  padding: 12px;
  border-radius: 8px;
  background: var(--wot-bg-card, #fff);
  border: 1rpx solid var(--wot-border-color-lighter, #eee);
}

.qc-panel__title {
  margin-bottom: 12px;
  font-size: 15px;
  font-weight: 600;
  color: var(--wot-text-main);
}
</style>
