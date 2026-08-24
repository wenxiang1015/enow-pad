<script setup lang="ts">
import type { EquipmentInspectionRow, EquipmentItem } from '@/types/production/equipmentItem'
import { onLoad, onUnload } from '@dcloudio/uni-app'

definePage({
  name: 'mesLotEquipmentItem',
  style: {
    navigationBarTitleText: '点检项目',
  },
})

let eventChannel: UniApp.EventChannel | null = null
const currentRow = ref<EquipmentInspectionRow>()

const isAllSelected = computed(() => {
  const list = currentRow.value?.itemList
  if (!list?.length)
    return false
  return list.every(item => item.inspectionFlag === '1')
})

const toggleSelectAll = () => {
  const list = currentRow.value?.itemList
  if (!list?.length)
    return
  const flag = isAllSelected.value ? '0' : '1'
  list.forEach((item) => {
    item.inspectionFlag = flag
  })
}

const toggleItem = (row: EquipmentItem) => {
  row.inspectionFlag = row.inspectionFlag === '1' ? '0' : '1'
}

const init = (row: EquipmentInspectionRow) => {
  currentRow.value = row
}

onLoad(() => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel = null
})
</script>

<template>
  <view v-if="currentRow?.itemList?.length" class="check-table">
    <view class="check-table__header">
      <view class="check-table__cell">
        <wd-checkbox :model-value="isAllSelected" @click="toggleSelectAll" />
      </view>
      <view class="check-table__cell">
        检验项目
      </view>
    </view>
    <wd-table :data="currentRow.itemList" :show-header="false" :fixed-header="false" class="check-table__body">
      <wd-table-column prop="itemId" label="" align="center" width="10%">
        <template #value="{ row }">
          <wd-checkbox
            :model-value="row.inspectionFlag === '1'"
            @click="toggleItem(row)"
          />
        </template>
      </wd-table-column>
      <wd-table-column prop="label" label="检验项目" align="center" width="90%" />
    </wd-table>
  </view>
  <view v-else class="empty-text">
    暂无点检项目
  </view>
</template>

<style scoped lang="scss">
.check-table {
  border: var(--wot-table-border-width, 1px) solid var(--wot-table-border-color, #e8e8e8);
  overflow: hidden;
  background: var(--wot-table-bg, #fff);
}

.check-table__header {
  display: grid;
  grid-template-columns: 10% 90%;
  background: var(--wot-table-bg, #fff);
}

.check-table__cell {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: var(--wot-table-cell-padding, 12px 16px);
  font-size: var(--wot-table-cell-font-size, 14px);
  line-height: var(--wot-table-cell-line-height, 1.5);
  color: var(--wot-table-color, #333);
  border-right: var(--wot-table-border-width, 1px) solid var(--wot-table-border-color, #e8e8e8);
  border-bottom: var(--wot-table-border-width, 1px) solid var(--wot-table-border-color, #e8e8e8);

  &:last-child {
    border-right: none;
  }
}

.check-table__body {
  :deep(.wd-table.is-border) {
    border: none;
  }
}

.empty-text {
  padding: 40rpx;
  text-align: center;
  color: var(--wot-text-secondary);
}
</style>
