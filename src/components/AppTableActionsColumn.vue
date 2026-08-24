<script setup lang="ts">
withDefaults(defineProps<{
  label?: string
  width?: number | string
}>(), {
  label: '操作',
  width: 80,
})
</script>

<template>
  <wd-table-column
    prop=""
    :label="label"
    align="center"
    :width="width"
  >
    <template #value="{ row }">
      <view class="table-actions">
        <slot :row="row" />
      </view>
    </template>
  </wd-table-column>
</template>

<style lang="scss" scoped>
.table-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
}
</style>