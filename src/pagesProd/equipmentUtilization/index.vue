<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { EquipmentUtilizationRate } from '@/types/production/equipmentUtilization'
import { onLoad, onPullDownRefresh } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

definePage({
  name: 'equipmentUtilizationIndex',
  style: {
    navigationBarTitleText: '设备使用率',
    enablePullDownRefresh: true,
  },
})

const toast = useGlobalToast()
const btnLoading = ref(false)
const showMonthPicker = ref(false)
const monthValue = ref<number>(dayjs().startOf('month').valueOf())
const dataArray = ref<EquipmentUtilizationRate[]>([])

const yearMonth = computed(() => dayjs(monthValue.value).format('YYYY-MM'))

const yearMonthLabel = computed(() => dayjs(monthValue.value).format('YYYY年M月'))

const monthDays = computed(() => dayjs(monthValue.value).daysInMonth())

const formatUtilizationRate = (value?: number) => {
  if (value === undefined || value === null)
    return '-'
  return `${(value * 100).toFixed(1)}%`
}

const getList = async () => {
  btnLoading.value = true
  try {
    const res = await http.get<ApiResult<EquipmentUtilizationRate[]>>('/production/equipmentInspection/utilizationRate', {
      yearMonth: yearMonth.value,
    })
    if (res.code === 200) {
      dataArray.value = res.data ?? []
      return
    }
    toast.error(res.msg || '加载设备使用率失败')
  }
  finally {
    btnLoading.value = false
  }
}

const onMonthConfirm = async () => {
  await getList()
}

const handleRefresh = async () => {
  await getList()
  uni.stopPullDownRefresh()
}

onLoad(async () => {
  await getList()
})

onPullDownRefresh(handleRefresh)
</script>

<template>
  <wd-datetime-picker
    v-model="monthValue"
    v-model:visible="showMonthPicker"
    type="year-month"
    @confirm="onMonthConfirm"
  />

  <view class="page-toolbar">
    <wd-form-item
      title="统计月份"
      :value="yearMonthLabel"
      is-link
      @click="showMonthPicker = true"
    />
    <wd-button size="small" :loading="btnLoading" @click="getList">
      刷新
    </wd-button>
  </view>

  <view class="summary-row">
    共 {{ dataArray.length }} 台设备，当月共 {{ monthDays }} 天
  </view>

  <wd-table :data="dataArray">
    <wd-table-column prop="equipmentNo" label="设备编号" fixed align="center" :width="120" />
    <wd-table-column prop="equipmentName" label="设备名称" align="center" :width="160" />
    <wd-table-column prop="useDays" label="使用天数" align="center" :width="100" />
    <wd-table-column prop="utilizationRate" label="使用率（使用天数/月总天数）" align="center" :width="220">
      <template #value="{ row }">
        {{ formatUtilizationRate(row.utilizationRate) }}
      </template>
    </wd-table-column>
  </wd-table>
</template>

<style lang="scss" scoped>
.page-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  margin-bottom: 12rpx;
}

.summary-row {
  margin-bottom: 16rpx;
  font-size: 24rpx;
  color: var(--wot-color-text-auxiliary, #999);
}
</style>