<script setup lang="ts">
import type { EquipmentInspection } from '@/types/production/equipmentInspection'
import { onLoad, onUnload } from '@dcloudio/uni-app'

definePage({
  name: 'equipmentInspectionItem',
  style: {
    navigationBarTitleText: '点检项目',
  },
})

const currentRow = ref<EquipmentInspection>({})

const contextDisplay = computed(() => ({
  equipmentNo: currentRow.value.equipmentNo || '-',
  equipmentName: currentRow.value.equipmentName || '-',
  lineNo: currentRow.value.lineNo || '-',
  lotNo: currentRow.value.lotNo || '-',
  productNo: currentRow.value.productNo || '-',
  productName: currentRow.value.productName || '-',
}))

const init = (row: EquipmentInspection) => {
  currentRow.value = row ?? {}
}

let eventChannel: UniApp.EventChannel | null = null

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
  <view class="context-card">
    <view class="context-row">
      <text class="context-label">设备编号</text>
      <text class="context-value">{{ contextDisplay.equipmentNo }}</text>
    </view>
    <view class="context-row">
      <text class="context-label">设备名称</text>
      <text class="context-value">{{ contextDisplay.equipmentName }}</text>
    </view>
    <view class="context-row">
      <text class="context-label">线号</text>
      <text class="context-value">{{ contextDisplay.lineNo }}</text>
    </view>
    <view class="context-row">
      <text class="context-label">生产批</text>
      <text class="context-value">{{ contextDisplay.lotNo }}</text>
    </view>
    <view class="context-row">
      <text class="context-label">品号</text>
      <text class="context-value">{{ contextDisplay.productNo }}</text>
    </view>
    <view class="context-row">
      <text class="context-label">品名</text>
      <text class="context-value">{{ contextDisplay.productName }}</text>
    </view>
  </view>

  <view v-if="currentRow.itemList?.length" class="check-table">
    <view class="check-table__header">
      <view class="check-table__cell">
        状态
      </view>
      <view class="check-table__cell">
        检验项目
      </view>
    </view>
    <wd-table :data="currentRow.itemList" :show-header="false" :fixed-header="false" class="check-table__body">
      <wd-table-column prop="inspectionFlag" label="状态" align="center" width="20%">
        <template #value="{ row }">
          {{ row.inspectionFlag === '1' ? '已检' : '未检' }}
        </template>
      </wd-table-column>
      <wd-table-column prop="label" label="检验项目" align="center" width="80%" />
    </wd-table>
  </view>
  <view v-else class="empty-text">
    暂无点检项目
  </view>
</template>

<style scoped lang="scss">
.context-card {
  margin-bottom: 20rpx;
  padding: 20rpx 24rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-card, #fff);
}

.context-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  line-height: 1.8;
}

.context-label {
  flex-shrink: 0;
  min-width: 120rpx;
  color: var(--wot-text-secondary, #969799);
}

.context-value {
  flex: 1;
  color: var(--wot-text-primary, #323233);
  word-break: break-all;
}

.check-table {
  overflow: hidden;
  border: 1px solid var(--wot-border-light, #ebedf0);
  border-radius: 8rpx;
}

.check-table__header {
  display: flex;
  background: var(--wot-bg-card, #fff);
  border-bottom: 1px solid var(--wot-border-light, #ebedf0);
}

.check-table__cell {
  flex: 1;
  padding: 20rpx 12rpx;
  text-align: center;
  font-weight: 600;
}

.empty-text {
  padding: 40rpx;
  text-align: center;
  color: var(--wot-text-secondary, #969799);
}
</style>