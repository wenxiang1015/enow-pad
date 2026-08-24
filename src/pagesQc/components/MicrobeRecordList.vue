<script setup lang="ts">
import type { QcMicrobeRecord } from '@/types/qc/microbeRecord'
import { reactive, ref, watch } from 'vue'
import http from '@/utils/request'

const props = defineProps<{
  itemCode?: string
  lotCode?: string
}>()

const loading = ref(false)
const dataList = reactive<QcMicrobeRecord[]>([])

const loadData = async () => {
  if (!props.itemCode || !props.lotCode) {
    dataList.length = 0
    return
  }
  loading.value = true
  try {
    const list = await http.get('/qc/microbeInspection/all', {
      md003: props.itemCode,
      batchNo: props.lotCode,
    }) as QcMicrobeRecord[]
    dataList.length = 0
    if (Array.isArray(list))
      dataList.push(...list)
  }
  finally {
    loading.value = false
  }
}

watch(
  () => [props.itemCode, props.lotCode],
  () => loadData(),
  { immediate: true },
)

defineExpose({ loadData })
</script>

<template>
  <view class="microbe-record-list">
    <view v-if="loading" class="qc-empty-tip">
      加载中...
    </view>
    <view v-else-if="!dataList.length" class="qc-empty-tip">
      暂无微生物检验记录
    </view>
    <view v-for="(row, index) in dataList" :key="row.id || index" class="qc-item-card">
      <view class="qc-info-row">
        <text class="qc-info-row__label">物料代码</text>
        <text class="qc-info-row__value">{{ row.md003 || '-' }}</text>
      </view>
      <view class="qc-info-row">
        <text class="qc-info-row__label">品名</text>
        <text class="qc-info-row__value">{{ row.mb002 || '-' }}</text>
      </view>
      <view class="qc-info-row">
        <text class="qc-info-row__label">批号</text>
        <text class="qc-info-row__value">{{ row.batchNo || '-' }}</text>
      </view>
      <view class="qc-info-row">
        <text class="qc-info-row__label">结论</text>
        <text class="qc-info-row__value">{{ row.conclusion || '-' }}</text>
      </view>
      <view class="qc-info-row">
        <text class="qc-info-row__label">测试类别</text>
        <text class="qc-info-row__value">{{ row.testType || '-' }}</text>
      </view>
      <view class="qc-info-row">
        <text class="qc-info-row__label">备注</text>
        <text class="qc-info-row__value">{{ row.remark || '-' }}</text>
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
@use './styles/qc-common.scss' as *;
</style>
