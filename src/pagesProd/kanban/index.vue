<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { EquipmentExceptionRecord } from '@/types/production/equipmentExceptionRecord'
import type { EquipmentInspection } from '@/types/production/equipmentInspection'
import type { ProductionInspection } from '@/types/production/productionInspection'
import type { ProductionKanban } from '@/types/production/productionKanban'
import type { WorkReportForm } from '@/types/production/workReport'
import dayjs from 'dayjs'
import { onLoad, onPullDownRefresh } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'
import { formatDateParam } from '@/utils/tools'
import { MES_LOT_DAY_LINE_JSON_STATUS } from '@/utils/mesLotDayLineJson'

definePage({
  name: 'productionKanban',
  style: {
    navigationBarTitleText: '生产现场看板',
    enablePullDownRefresh: true,
  },
})

interface ChecklistItem {
  key: string
  label: string
  done: boolean
}

interface ReviewItem {
  key: string
  label: string
  status?: string
}

interface ReviewStatusView {
  label: string
  tone: 'empty' | 'draft' | 'pending' | 'pass' | 'reject' | 'unknown'
}

const toast = useGlobalToast()
const btnLoading = ref(false)
const showDatePicker = ref(false)
const showShiftPicker = ref(false)
const showBoardPicker = ref(false)
const workDateValue = ref<string | number>(dayjs().startOf('day').valueOf())
const sailings = ref('0')
const boardOptions = ref<Array<{ value: number, label: string }>>([])
const selectedDayLineId = ref<number | string>('')
const board = reactive<ProductionKanban>({})
const inspections = ref<ProductionInspection[]>([])
const exceptions = ref<EquipmentExceptionRecord[]>([])
const workReports = ref<WorkReportForm[]>([])
const equipments = ref<EquipmentInspection[]>([])

const shiftOptions = [
  { value: '0', label: '白班' },
  { value: '1', label: '晚班' },
]

const workDate = computed(() => formatDateParam(workDateValue.value))

const workDateLabel = computed(() => {
  const date = dayjs(workDateValue.value)
  return date.isValid() ? date.format('YYYY-MM-DD') : '选择日期'
})

const shiftLabel = computed(() => {
  return shiftOptions.find(item => item.value === sailings.value)?.label || '白班'
})

const selectedBoardLabel = computed(() => {
  const current = boardOptions.value.find(item => item.value === Number(selectedDayLineId.value))
  return current?.label || '请选择批次'
})

const formatDateTime = (value?: string) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : value
}

const displayValue = (value?: string | number | null) => {
  if (value === undefined || value === null || value === '')
    return '-'
  return String(value)
}

const latestWorkReport = computed(() => workReports.value[0])

const checklistItems = computed<ChecklistItem[]>(() => [
  { key: 'materialCheck', label: '物料点检', done: board.materialCheck === '1' },
  { key: 'openLine', label: '开线', done: board.openLine === '1' },
  { key: 'closeLine', label: '清线', done: board.closeLine === '1' },
  { key: 'firstLine', label: '首件', done: board.firstLine === '1' },
  { key: 'cleanDisinfection', label: '清洁消毒', done: board.cleanDisinfection === '1' },
])

const reviewItems = computed<ReviewItem[]>(() => [
  { key: 'qcOpenReview', label: '品质开线复核', status: board.qcOpenReview },
  { key: 'qcCloseReview', label: '品质清线复核', status: board.qcCloseReview },
  { key: 'firstReview', label: '首件复核', status: board.firstReview },
])

const formatReviewStatus = (status?: string): ReviewStatusView => {
  const value = String(status ?? '').trim()
  if (!value)
    return { label: '未提交', tone: 'empty' }
  if (value === MES_LOT_DAY_LINE_JSON_STATUS.DRAFT)
    return { label: '草稿', tone: 'draft' }
  if (value === MES_LOT_DAY_LINE_JSON_STATUS.PENDING)
    return { label: '待复核', tone: 'pending' }
  if (value === MES_LOT_DAY_LINE_JSON_STATUS.PASS)
    return { label: '已通过', tone: 'pass' }
  if (value === MES_LOT_DAY_LINE_JSON_STATUS.REJECT)
    return { label: '已驳回', tone: 'reject' }
  return { label: value, tone: 'unknown' }
}

const reviewStatusClass = (tone: ReviewStatusView['tone']) => `kanban-review__status--${tone}`

const productionMetrics = computed(() => [
  { label: '净含量', value: displayValue(board.netContent) },
  { label: '批号', value: displayValue(board.lotCode) },
  { label: '实际人数', value: displayValue(board.actualHeadcount) },
  { label: '标准人数', value: displayValue(board.standardNums) },
  { label: '标准产能', value: displayValue(board.standardCapacity) },
  { label: '取样数量', value: displayValue(board.cpSampleNums) },
  { label: '不良数量', value: displayValue(board.cpDefectiveNums) },
])

const workReportMetrics = computed(() => {
  const report = latestWorkReport.value
  return [
    { label: '报工时间', value: formatDateTime(report?.createTime) },
    { label: '报工产量', value: displayValue(report?.reportedQuantity) },
    { label: '平均产能', value: displayValue(report?.averageCapacity) },
    { label: '生产时长', value: displayValue(report?.productionDuration) },
  ]
})

const buildBoardLabel = (item: ProductionKanban) => {
  const lotNo = String(item.lotNo ?? '').trim()
  const lineNo = String(item.lineNo ?? '').trim()
  const itemName = String(item.itemName ?? '').trim()
  const shortName = itemName.length > 14 ? `${itemName.slice(0, 14)}…` : itemName
  return [lineNo, lotNo, shortName].filter(Boolean).join(' · ') || `记录 #${item.dayLineId}`
}

const loadBoardOptions = async () => {
  const res = await http.get<ApiResult<ProductionKanban[]>>('/production/mesLotDayLine/kanban/list', {
    workDate: workDate.value,
    sailings: sailings.value,
  })
  const rows = res?.code === 200 ? (res.data ?? []) : []
  boardOptions.value = rows
    .filter(item => item.dayLineId)
    .map(item => ({
      value: item.dayLineId!,
      label: buildBoardLabel(item),
    }))

  if (!boardOptions.value.length) {
    selectedDayLineId.value = ''
    return
  }

  const exists = boardOptions.value.some(item => item.value === Number(selectedDayLineId.value))
  if (!exists)
    selectedDayLineId.value = boardOptions.value[0].value
}

const applyBoardRow = (row?: ProductionKanban) => {
  Object.keys(board).forEach((key) => {
    delete (board as Record<string, unknown>)[key]
  })
  if (row)
    Object.assign(board, row)
}

const loadRelatedData = async (processId?: number, lotNo?: string) => {
  inspections.value = []
  exceptions.value = []
  workReports.value = []
  equipments.value = []

  if (!processId)
    return

  const [inspectionRes, exceptionRes, workReportRes] = await Promise.all([
    http.get<TableData<ProductionInspection>>('/sc/productionInspection/list', {
      verificationId: processId,
      pageNum: 1,
      pageSize: 20,
    }),
    http.get<TableData<EquipmentExceptionRecord>>('/sc/equipmentExceptionRecord/list', {
      verificationId: processId,
      pageNum: 1,
      pageSize: 20,
    }),
    http.get<TableData<WorkReportForm>>('/sc/workReport/list', {
      verificationId: processId,
      pageNum: 1,
      pageSize: 5,
    }),
  ])

  inspections.value = inspectionRes?.rows ?? []
  exceptions.value = exceptionRes?.rows ?? []
  workReports.value = workReportRes?.rows ?? []

  if (lotNo) {
    const equipmentRes = await http.get<TableData<EquipmentInspection>>('/production/equipmentInspection/list', {
      lotNo,
      pageNum: 1,
      pageSize: 50,
    })
    const rows = equipmentRes?.rows ?? []
    const uniqueMap = new Map<string, EquipmentInspection>()
    rows.forEach((row) => {
      const key = String(row.equipmentNo ?? row.equipmentName ?? row.id ?? '')
      if (key && !uniqueMap.has(key))
        uniqueMap.set(key, row)
    })
    equipments.value = Array.from(uniqueMap.values())
  }
}

const loadBoardData = async () => {
  const dayLineId = Number(selectedDayLineId.value)
  if (!dayLineId) {
    applyBoardRow()
    inspections.value = []
    exceptions.value = []
    workReports.value = []
    equipments.value = []
    return
  }

  btnLoading.value = true
  try {
    const res = await http.get<ApiResult<ProductionKanban[]>>('/production/mesLotDayLine/kanban/list', {
      dayLineId,
    })
    const row = res?.code === 200 ? res.data?.[0] : undefined
    applyBoardRow(row)
    await loadRelatedData(row?.processId, row?.lotNo)
  }
  catch (err) {
    console.error('[kanban] load board data failed', err)
    toast.error('看板数据加载失败')
  }
  finally {
    btnLoading.value = false
  }
}

const reloadAll = async () => {
  await loadBoardOptions()
  if (!boardOptions.value.length) {
    applyBoardRow()
    inspections.value = []
    exceptions.value = []
    workReports.value = []
    equipments.value = []
    return
  }
  await loadBoardData()
}

const onDateConfirm = async () => {
  selectedDayLineId.value = ''
  await reloadAll()
}

const onShiftConfirm = async () => {
  selectedDayLineId.value = ''
  await reloadAll()
}

const onBoardConfirm = async () => {
  await loadBoardData()
}

const handleRefresh = async () => {
  await reloadAll()
  uni.stopPullDownRefresh()
}

onLoad(async () => {
  await reloadAll()
})

onPullDownRefresh(handleRefresh)
</script>

<template>
  <wd-datetime-picker
    v-model="workDateValue"
    v-model:visible="showDatePicker"
    type="date"
    @confirm="onDateConfirm"
  />
  <wd-select-picker
    v-model="sailings"
    v-model:visible="showShiftPicker"
    type="radio"
    :columns="shiftOptions"
    @confirm="onShiftConfirm"
  />
  <wd-select-picker
    v-model="selectedDayLineId"
    v-model:visible="showBoardPicker"
    type="radio"
    :columns="boardOptions"
    @confirm="onBoardConfirm"
  />

  <view class="kanban-page">
    <view class="kanban-toolbar">
      <wd-form-item
        title="生产日期"
        :value="workDateLabel"
        is-link
        @click="showDatePicker = true"
      />
      <wd-form-item
        title="班次"
        :value="shiftLabel"
        is-link
        @click="showShiftPicker = true"
      />
      <wd-form-item
        title="生产批次"
        :value="selectedBoardLabel"
        is-link
        @click="showBoardPicker = true"
      />
      <wd-button size="small" :loading="btnLoading" @click="reloadAll">
        刷新
      </wd-button>
    </view>

    <view v-if="!boardOptions.length && !btnLoading" class="kanban-empty">
      当前日期班次暂无排班记录
    </view>

    <template v-else-if="board.dayLineId">
      <view class="kanban-hero">
        <view class="kanban-hero__top">
          <view class="kanban-hero__badge">
            {{ shiftLabel }}
          </view>
          <view class="kanban-hero__time">
            {{ formatDateTime(board.createTime) }}
          </view>
        </view>
        <view class="kanban-hero__lot">
          {{ board.lotNo || '-' }}
        </view>
        <view class="kanban-hero__name">
          {{ board.itemName || '-' }}
        </view>
        <view class="kanban-hero__meta">
          <text>{{ board.lineNo || '-' }}</text>
          <text>{{ board.confirmer || '-' }}</text>
          <text>{{ board.itemCode || '-' }}</text>
        </view>
      </view>

      <view class="kanban-grid">
        <view class="kanban-panel">
          <view class="kanban-panel__title">
            确认进度
          </view>
          <view class="kanban-checklist">
            <view
              v-for="item in checklistItems"
              :key="item.key"
              class="kanban-checklist__item"
            >
              <wd-icon
                :name="item.done ? 'check' : 'close'"
                :color="item.done ? 'var(--wot-success-main)' : 'var(--wot-text-auxiliary)'"
                size="18px"
              />
              <text>{{ item.label }}</text>
            </view>
          </view>
          <view class="kanban-review">
            <view class="kanban-review__title">
              品质复核
            </view>
            <view
              v-for="item in reviewItems"
              :key="item.key"
              class="kanban-review__row"
            >
              <text class="kanban-review__label">
                {{ item.label }}
              </text>
              <text
                class="kanban-review__status"
                :class="reviewStatusClass(formatReviewStatus(item.status).tone)"
              >
                {{ formatReviewStatus(item.status).label }}
              </text>
            </view>
          </view>
        </view>

        <view class="kanban-panel">
          <view class="kanban-panel__title">
            生产参数
          </view>
          <view class="kanban-metrics">
            <view
              v-for="metric in productionMetrics"
              :key="metric.label"
              class="kanban-metrics__item"
            >
              <text class="kanban-metrics__label">
                {{ metric.label }}
              </text>
              <text class="kanban-metrics__value">
                {{ metric.value }}
              </text>
            </view>
          </view>
        </view>
      </view>

      <view class="kanban-panel">
        <view class="kanban-panel__title">
          报工概况
        </view>
        <view v-if="latestWorkReport" class="kanban-metrics kanban-metrics--4">
          <view
            v-for="metric in workReportMetrics"
            :key="metric.label"
            class="kanban-metrics__item"
          >
            <text class="kanban-metrics__label">
              {{ metric.label }}
            </text>
            <text class="kanban-metrics__value">
              {{ metric.value }}
            </text>
          </view>
        </view>
        <view v-else class="kanban-panel__empty">
          暂无报工记录
        </view>
      </view>

      <view class="kanban-grid">
        <view class="kanban-panel">
          <view class="kanban-panel__title">
            生产巡检
          </view>
          <view v-if="inspections.length" class="kanban-records">
            <view
              v-for="row in inspections"
              :key="row.id"
              class="kanban-records__row"
            >
              <view class="kanban-records__head">
                <text>{{ row.createBy || '-' }}</text>
                <text>{{ formatDateTime(row.createTime) }}</text>
              </view>
              <view class="kanban-records__body">
                {{ row.remark || '无备注' }}
              </view>
            </view>
          </view>
          <view v-else class="kanban-panel__empty">
            暂无巡检记录
          </view>
        </view>

        <view class="kanban-panel">
          <view class="kanban-panel__title">
            设备异常
          </view>
          <view v-if="exceptions.length" class="kanban-records">
            <view
              v-for="row in exceptions"
              :key="row.id"
              class="kanban-records__row"
            >
              <view class="kanban-records__head">
                <text>{{ formatDateTime(row.abnormalTime) }}</text>
                <text>{{ formatDateTime(row.normalTime) }}</text>
              </view>
              <view class="kanban-records__body">
                {{ row.abnormalReason || '-' }}
              </view>
            </view>
          </view>
          <view v-else class="kanban-panel__empty">
            暂无异常记录
          </view>
        </view>
      </view>

      <view class="kanban-panel">
        <view class="kanban-panel__title">
          关联设备
        </view>
        <view v-if="equipments.length" class="kanban-equipment">
          <view class="kanban-equipment__head">
            <text>设备名称</text>
            <text>设备编号</text>
          </view>
          <view
            v-for="row in equipments"
            :key="`${row.equipmentNo}-${row.id}`"
            class="kanban-equipment__row"
          >
            <text>{{ row.equipmentName || '-' }}</text>
            <text>{{ row.equipmentNo || '-' }}</text>
          </view>
        </view>
        <view v-else class="kanban-panel__empty">
          暂无设备点检记录
        </view>
      </view>
    </template>
  </view>
</template>

<style lang="scss" scoped>
.kanban-page { box-sizing: border-box; padding: 24rpx; }
.kanban-toolbar { display: flex; flex-direction: column; gap: 8rpx; margin-bottom: 20rpx; }
.kanban-empty, .kanban-panel__empty { padding: 28rpx 0; text-align: center; font-size: 24rpx; color: var(--wot-color-text-auxiliary, #999); }
.kanban-hero { margin-bottom: 20rpx; padding: 28rpx; border-radius: 24rpx; background: linear-gradient(135deg, rgba(22, 119, 255, 0.12), rgba(22, 119, 255, 0.04)); border: 1px solid rgba(22, 119, 255, 0.12); }
.kanban-hero__top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16rpx; }
.kanban-hero__badge { padding: 4rpx 16rpx; border-radius: 999px; font-size: 22rpx; color: var(--wot-theme-color, #1677ff); background: rgba(22, 119, 255, 0.12); }
.kanban-hero__time { font-size: 22rpx; color: var(--wot-color-text-auxiliary, #999); }
.kanban-hero__lot { margin-bottom: 8rpx; font-size: 34rpx; font-weight: 700; color: var(--wot-color-text-main, #1f1f1f); }
.kanban-hero__name { margin-bottom: 12rpx; font-size: 26rpx; line-height: 1.5; color: var(--wot-color-text-secondary, #666); }
.kanban-hero__meta { display: flex; flex-wrap: wrap; gap: 16rpx; font-size: 24rpx; color: var(--wot-color-text-auxiliary, #999); }
.kanban-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20rpx; margin-bottom: 20rpx; }
.kanban-panel { margin-bottom: 20rpx; padding: 24rpx; border-radius: 20rpx; background: var(--wot-color-bg-card, #fff); box-shadow: 0 8rpx 24rpx rgba(15, 23, 42, 0.04); }
.kanban-panel__title { margin-bottom: 20rpx; padding-left: 16rpx; border-left: 6rpx solid var(--wot-theme-color, #1677ff); font-size: 28rpx; font-weight: 700; color: var(--wot-color-text-main, #1f1f1f); }
.kanban-checklist { display: flex; flex-wrap: wrap; gap: 16rpx; }
.kanban-checklist__item { display: inline-flex; align-items: center; gap: 8rpx; min-width: calc(50% - 8rpx); padding: 16rpx 20rpx; border-radius: 16rpx; font-size: 24rpx; color: var(--wot-color-text-main, #1f1f1f); background: var(--wot-color-bg-light, #f7f8fa); }
.kanban-review { margin-top: 20rpx; padding-top: 20rpx; border-top: 1px solid var(--wot-color-border-light, #f0f0f0); }
.kanban-review__title { margin-bottom: 12rpx; font-size: 24rpx; font-weight: 600; color: var(--wot-color-text-secondary, #666); }
.kanban-review__row { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; padding: 12rpx 0; }
.kanban-review__label { font-size: 24rpx; color: var(--wot-color-text-main, #1f1f1f); }
.kanban-review__status { padding: 4rpx 14rpx; border-radius: 999px; font-size: 22rpx; line-height: 1.4; }
.kanban-review__status--empty { color: var(--wot-color-text-auxiliary, #999); background: var(--wot-color-bg-light, #f7f8fa); }
.kanban-review__status--draft { color: var(--wot-color-text-secondary, #666); background: rgba(0, 0, 0, 0.04); }
.kanban-review__status--pending { color: var(--wot-warning-main, #fa8c16); background: rgba(250, 140, 22, 0.12); }
.kanban-review__status--pass { color: var(--wot-success-main, #52c41a); background: rgba(82, 196, 26, 0.12); }
.kanban-review__status--reject { color: var(--wot-danger-main, #ff4d4f); background: rgba(255, 77, 79, 0.12); }
.kanban-review__status--unknown { color: var(--wot-color-text-secondary, #666); background: var(--wot-color-bg-light, #f7f8fa); }
.kanban-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16rpx; }
.kanban-metrics--4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.kanban-metrics__item { padding: 16rpx 18rpx; border-radius: 14rpx; background: var(--wot-color-bg-light, #f7f8fa); }
.kanban-metrics__label { display: block; margin-bottom: 8rpx; font-size: 22rpx; color: var(--wot-color-text-auxiliary, #999); }
.kanban-metrics__value { display: block; font-size: 26rpx; font-weight: 600; line-height: 1.4; word-break: break-all; color: var(--wot-color-text-main, #1f1f1f); }
.kanban-records__row { padding: 16rpx 0; border-bottom: 1px solid var(--wot-color-border-light, #f0f0f0); }
.kanban-records__row:last-child { border-bottom: none; padding-bottom: 0; }
.kanban-records__head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; margin-bottom: 8rpx; font-size: 22rpx; color: var(--wot-color-text-auxiliary, #999); }
.kanban-records__body { font-size: 24rpx; line-height: 1.5; color: var(--wot-color-text-main, #1f1f1f); }
.kanban-equipment__head, .kanban-equipment__row { display: grid; grid-template-columns: 1.2fr 1fr; gap: 16rpx; padding: 14rpx 0; font-size: 24rpx; }
.kanban-equipment__head { color: var(--wot-color-text-auxiliary, #999); border-bottom: 1px solid var(--wot-color-border-light, #f0f0f0); }
.kanban-equipment__row { color: var(--wot-color-text-main, #1f1f1f); border-bottom: 1px solid var(--wot-color-border-light, #f0f0f0); }
.kanban-equipment__row:last-child { border-bottom: none; }
@media screen and (max-width: 768px) { .kanban-grid { grid-template-columns: 1fr; } }
</style>
