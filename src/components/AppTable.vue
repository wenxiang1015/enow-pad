<script setup lang="ts">
/**
 * 项目通用表格容器，对 wd-table 的封装。
 * 最后一列会自动固定在最右侧，适用于操作列等场景。
 * 左固定列请使用 wd-table-column 的 fixed 属性。
 */
defineOptions({
  inheritAttrs: false,
})
</script>

<template>
  <view class="app-table">
    <wd-table v-bind="$attrs">
      <slot />
    </wd-table>
  </view>
</template>

<style lang="scss" scoped>
.app-table {
  :deep(.wd-table__cell.is-last) {
    position: sticky !important;
    left: auto !important;
    right: 0;
    z-index: 1;
    background: var(--wot-table-bg, #fff);
  }

  :deep(.wd-table__header .wd-table__cell.is-last) {
    z-index: 3;
  }

  :deep(.wd-table__cell.is-last.is-stripe) {
    background: var(--wot-table-stripe-bg, #fafafa);
  }

  :deep(.wd-table__cell.is-last::after) {
    content: ' ';
    position: absolute;
    left: -30rpx;
    top: 0;
    width: 30rpx;
    height: 100%;
    background: linear-gradient(90deg, rgba(0, 0, 0, 0.04) 0%, transparent 100%);
    pointer-events: none;
  }
}
</style>
