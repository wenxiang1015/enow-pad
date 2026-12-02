<script setup lang="ts">
import type { EChartsCoreOption } from 'echarts/core'
import type { ApiResult } from '@/types/common/apiResult'
import type { MakeUpBalanceInfo, MesMakeUp } from '@/types/mes/makeUp'
import type { WipEqpMaterialLog } from '@/types/mes/wipEqpMaterialLog'
import type { ApsProductionTask } from '@/types/plan/apsProductionTask'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { MesMaterialUp } from '@/types/production/mesMaterialUp'
import type { MesUserHoursTimeRange } from '@/types/production/mesUserHours'
import type { SopMakeEquipment } from '@/types/sop/sopMakeEquipment'
import type {
  EsiItemLog,
  MakeEquipmentArgOption,
  MakeUpClItem,
  MakeUpItemT0,
  MakeUpProcessItem,
  SopMakeUpItem,
} from '@/types/sop/sopMakeUpItem'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import ChartGrid from '@/components/ChartGrid.vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { formatDisplayNumber, toPercent } from '@/utils/number'
import { resolvePageQueryParam } from '@/utils/pageContext'
import {
  applyPhaseStartFromMaterialUp,
  applyPhaseTimeRange,
  bringInEsiLogs,
  buildParamChartOptions,
  clearProcessActuals,
  computeMakeUpActualNums,
  emptyBalanceInfo,
  formatActualRange,
  formatDateTime,
  formatDuration,
  isDurationInRange,
  normalizeClArray,
  normalizeItemArrayT0,
  normalizeProcessArray,
  paramUnit,
  parseJsonArray,
} from '@/utils/production/makeUpProcess'
import http from '@/utils/request'

definePage({
  name: 'mesLotDayLineMakeUp',
  style: {
    navigationBarTitleText: '配制工艺',
  },
})

const toast = useGlobalToast()
const loading = ref(false)
const btnLoading = ref(false)
const lotDayId = ref<number>()
const dayLine = reactive<MesLotDayLine>({})
const makeNums = ref<string | number>()
const startTime = ref('')
const endTime = ref('')
const labCode = ref('')
const processArray = reactive<MakeUpProcessItem[]>([])
const argsArray = ref<MakeEquipmentArgOption[]>([])
const sopHint = ref('')
const chartOptionsList = ref<EChartsCoreOption[]>([])
const chartLoading = ref(false)
const materialLogList = ref<MesMaterialUp[]>([])
const materialLogLoading = ref(false)
const clArray = reactive<MakeUpClItem[]>([])
const itemArrayT0 = reactive<MakeUpItemT0[]>([])
const actualNums = ref<number>(0)
const wlReason = ref('')
const balanceInfo = reactive<MakeUpBalanceInfo>(emptyBalanceInfo())
const showPhaseTimePicker = ref(false)
const phaseTimePickerValue = ref<string | number>('')
const phaseTimeEdit = ref<{ index: number, field: 'startTime' | 'endTime' } | null>(null)

const unwrapList = <T>(res: T[] | ApiResult<T[]> | undefined): T[] => {
  if (!res)
    return []
  return Array.isArray(res) ? res : (res.data ?? [])
}

const formatTime = (value?: string) => {
  return formatDateTime(value) || '-'
}

const toPickerTimestamp = (value?: string | null) => {
  if (!value)
    return Date.now()
  const date = dayjs(value)
  return date.isValid() ? date.valueOf() : Date.now()
}

const openPhaseTimePicker = (index: number, field: 'startTime' | 'endTime') => {
  const item = processArray[index]
  if (!item)
    return
  phaseTimeEdit.value = { index, field }
  phaseTimePickerValue.value = toPickerTimestamp(item[field])
  showPhaseTimePicker.value = true
}

const onPhaseTimeConfirm = (payload?: { value?: string | number } | string | number) => {
  const edit = phaseTimeEdit.value
  if (!edit)
    return
  const item = processArray[edit.index]
  if (!item)
    return
  const raw = typeof payload === 'object' && payload != null && 'value' in payload
    ? payload.value
    : (payload ?? phaseTimePickerValue.value)
  const formatted = dayjs(raw as string | number)
  if (!formatted.isValid()) {
    toast.error('时间格式无效')
    return
  }
  item[edit.field] = formatted.format('YYYY-MM-DD HH:mm:ss')
  if (item.startTime && item.endTime && dayjs(item.startTime).isAfter(dayjs(item.endTime)))
    toast.error('开始时间不能晚于结束时间，请调整后再带入')
  phaseTimeEdit.value = null
  void loadParamCharts()
}

const resolveEsiQueryRange = () => {
  const times = processArray
    .flatMap(item => [item.startTime, item.endTime])
    .filter((t): t is string => !!t)
    .map(t => dayjs(t))
    .filter(t => t.isValid())
  const batchStart = startTime.value ? dayjs(startTime.value) : null
  const batchEnd = endTime.value ? dayjs(endTime.value) : dayjs()
  let minTime = batchStart
  let maxTime = batchEnd
  for (const t of times) {
    if (!minTime || t.isBefore(minTime))
      minTime = t
    if (!maxTime || t.isAfter(maxTime))
      maxTime = t
  }
  return {
    startTime: minTime?.format('YYYY-MM-DD HH:mm:ss') || startTime.value,
    endTime: maxTime?.format('YYYY-MM-DD HH:mm:ss') || endTime.value || dayjs().format('YYYY-MM-DD HH:mm:ss'),
  }
}

const validatePhaseTimeRanges = () => {
  for (const item of processArray) {
    const label = item.category ? `${item.category}分项` : '分项'
    if (!item.startTime || !item.endTime) {
      toast.error(`请先设置${label}的起止时间`)
      return false
    }
    if (dayjs(item.startTime).isAfter(dayjs(item.endTime))) {
      toast.error(`${label}开始时间不能晚于结束时间`)
      return false
    }
  }
  return true
}

const erpCode = computed(() => String(dayLine.itemCode || dayLine.productNo || '').trim())
const equipmentNo = computed(() => String(dayLine.lineNo || '').trim())

const display = computed(() => ({
  lotNo: dayLine.lotNo,
  productNo: erpCode.value,
  productName: dayLine.itemName || dayLine.productName,
  labCode: labCode.value || '-',
  makeNums: makeNums.value ?? '-',
  lotCode: dayLine.lotCode,
  equipmentNo: equipmentNo.value,
  startTime: formatTime(startTime.value),
  endTime: formatTime(endTime.value),
  remark: dayLine.remark,
}))

const t0DisplayList = computed(() => {
  return itemArrayT0.filter(item => item.type !== '卫生指标' && item.type !== '重金属')
})

const displayNum = (value: unknown) => formatDisplayNumber(value, 2)
const displayPercent = (value: unknown) => toPercent(value) || '-'

const replaceArray = <T>(target: T[], next: T[]) => {
  target.splice(0, target.length, ...next)
}

const resetBalance = () => {
  Object.assign(balanceInfo, emptyBalanceInfo())
  actualNums.value = 0
  wlReason.value = ''
}

const loadMakeNums = async (lotNo: string) => {
  const code = lotNo.trim()
  if (!code) {
    makeNums.value = dayLine.inNums
    return
  }
  const res = await http.get<ApiResult<ApsProductionTask>>(
    `/plan/task/byTaskCode/${encodeURIComponent(code)}`,
  )
  if (res?.code === 200 && res.data?.batchPlanQuantity != null)
    makeNums.value = res.data.batchPlanQuantity
  else
    makeNums.value = dayLine.inNums
}

const loadHoursRange = async (id: number) => {
  const res = await http.get<ApiResult<MesUserHoursTimeRange>>('/production/mesUserHours/timeRange', {
    lotDayId: id,
  })
  if (res?.code === 200) {
    startTime.value = res.data?.startTime || ''
    endTime.value = res.data?.endTime || ''
  }
  else {
    startTime.value = ''
    endTime.value = ''
  }
}

const loadMaterialLogs = async (lotNo?: string) => {
  materialLogList.value = []
  const no = String(lotNo || '').trim()
  if (!no)
    return
  materialLogLoading.value = true
  try {
    const res = await http.get<MesMaterialUp[] | ApiResult<MesMaterialUp[]>>(
      '/production/mesMaterialUp/list',
      { lotNo: no },
    )
    materialLogList.value = unwrapList(res)
  }
  catch (err) {
    console.error('[mesLotDayLine makeUp] load material up failed', err)
  }
  finally {
    materialLogLoading.value = false
  }
}

const loadEquipmentArgs = async (eqNo: string) => {
  argsArray.value = []
  if (!eqNo)
    return
  let list = unwrapList(await http.get<SopMakeEquipment[] | ApiResult<SopMakeEquipment[]>>(
    '/sop/makeEquipment/all',
    { equipmentNo: eqNo },
  ))
  let matched = list.find(item => item.equipmentNo === eqNo) || list[0]
  if (!matched?.argsArray) {
    list = unwrapList(await http.get<SopMakeEquipment[] | ApiResult<SopMakeEquipment[]>>(
      '/sop/makeEquipment/all',
      { parentNo: eqNo },
    ))
    matched = list.find(item => item.equipmentNo === eqNo) || list[0]
  }
  argsArray.value = parseJsonArray<MakeEquipmentArgOption>(matched?.argsArray)
}

const loadSavedMakeUp = async (lotNo?: string) => {
  const code = String(lotNo || '').trim()
  if (!code)
    return undefined
  const res = await http.get<ApiResult<MesMakeUp>>(`/mes/makeUp/${encodeURIComponent(code)}`)
  if (res?.code === 200)
    return res.data
}

const loadBalanceInfo = async () => {
  const lotNo = String(dayLine.lotNo || '').trim()
  if (!lotNo)
    return
  const res = await http.get<ApiResult<MakeUpBalanceInfo>>(`/mes/makeUp/balanceInfo/${encodeURIComponent(lotNo)}`, {
    actualNums: actualNums.value,
    erpCode: erpCode.value,
    lotCode: dayLine.lotCode,
  })
  if (res?.code === 200 && res.data)
    Object.assign(balanceInfo, { ...emptyBalanceInfo(), ...res.data })
}

const refreshBalance = async () => {
  const nums = computeMakeUpActualNums(processArray)
  actualNums.value = nums.actualNums
  await loadBalanceInfo()
}

const applyRequirementArrays = (sopData?: SopMakeUpItem, saved?: MesMakeUp) => {
  replaceArray(clArray, normalizeClArray(saved?.clArray || sopData?.clArray))
  if (saved?.itemArrayT0)
    replaceArray(itemArrayT0, normalizeItemArrayT0(saved.itemArrayT0))
  else
    replaceArray(itemArrayT0, normalizeItemArrayT0(sopData?.itemArrayT0, true))
  wlReason.value = saved?.wlReason || ''
}

const resetProcess = () => {
  labCode.value = ''
  sopHint.value = ''
  processArray.length = 0
  argsArray.value = []
  chartOptionsList.value = []
  clArray.length = 0
  itemArrayT0.length = 0
  resetBalance()
}

const loadSopProcess = async () => {
  resetProcess()
  if (!erpCode.value || !equipmentNo.value) {
    sopHint.value = '缺少设备或erp编码，无法匹配配制工艺'
    return
  }
  if (makeNums.value === undefined || makeNums.value === null || makeNums.value === '') {
    sopHint.value = '缺少配制量，无法按上下限匹配配制工艺'
    return
  }
  const res = await http.get<ApiResult<SopMakeUpItem>>('/sop/makeUpItem/getByParams', {
    erpCode: erpCode.value,
    equipmentNo: equipmentNo.value,
    makeNums: makeNums.value,
  })
  if (!(res?.code === 200 && res.data?.processArray)) {
    sopHint.value = res?.msg || '请维护配制工艺'
    toast.error(sopHint.value)
    return
  }
  labCode.value = res.data.labCode || ''
  const parsed = parseJsonArray<MakeUpProcessItem>(res.data.processArray)
  normalizeProcessArray(parsed)
  const lotNo = String(dayLine.lotNo || '').trim()
  if (lotNo) {
    try {
      const upList = unwrapList(await http.get<WipEqpMaterialLog[] | ApiResult<WipEqpMaterialLog[]>>(
        '/mes/allMaterialUpList',
        { mode: 0, baselotno: lotNo },
      ))
      applyPhaseStartFromMaterialUp(parsed, upList, startTime.value, endTime.value)
    }
    catch (err) {
      console.error('[mesLotDayLine makeUp] load material up list failed', err)
    }
  }
  applyPhaseTimeRange(parsed, startTime.value, endTime.value)
  processArray.push(...parsed)
  await loadEquipmentArgs(res.data.equipmentNo || equipmentNo.value)
  const saved = await loadSavedMakeUp(dayLine.lotNo)
  applyRequirementArrays(res.data, saved)
  await refreshBalance()
}

const loadParamCharts = async () => {
  chartOptionsList.value = []
  if (!processArray.length || !equipmentNo.value || !startTime.value)
    return
  chartLoading.value = true
  try {
    if (!argsArray.value.length)
      await loadEquipmentArgs(equipmentNo.value)
    const queryRange = resolveEsiQueryRange()
    const logs = unwrapList(await http.get<EsiItemLog[] | ApiResult<EsiItemLog[]>>('/mes/allEsiItemLog', {
      startTime: queryRange.startTime,
      endTime: queryRange.endTime,
      equipmentNo: equipmentNo.value,
    }))
    chartOptionsList.value = buildParamChartOptions({
      logs,
      argsArray: argsArray.value,
      startTime: queryRange.startTime,
      endTime: queryRange.endTime,
      processArray,
    }) as EChartsCoreOption[]
  }
  catch (err) {
    console.error('[mesLotDayLine makeUp] load param charts failed', err)
  }
  finally {
    chartLoading.value = false
  }
}

const loadExtras = async () => {
  const lotNo = String(dayLine.lotNo || '')
  const id = lotDayId.value
  await Promise.all([
    lotNo ? loadMakeNums(lotNo) : Promise.resolve(),
    id ? loadHoursRange(id) : Promise.resolve(),
    lotNo ? loadMaterialLogs(lotNo) : Promise.resolve(),
  ])
  await loadSopProcess()
  await loadParamCharts()
}

const applyDayLine = async (item?: MesLotDayLine | number) => {
  if (typeof item === 'number') {
    await loadDayLineById(item)
    return
  }
  if (!item)
    return
  Object.assign(dayLine, item)
  lotDayId.value = item.id
  await loadExtras()
}

const loadDayLineById = async (id: number) => {
  loading.value = true
  try {
    let res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (!(res.code === 200 && res.data))
      res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (res.code === 200 && res.data) {
      Object.assign(dayLine, res.data)
      lotDayId.value = id
      await loadExtras()
    }
    else {
      toast.error(res.msg || '加载生产批班次失败')
    }
  }
  catch (err) {
    console.error('[mesLotDayLine makeUp] load day line failed', err)
    toast.error('加载生产批班次失败')
  }
  finally {
    loading.value = false
  }
}

const bringIn = async () => {
  if (btnLoading.value)
    return
  if (!processArray.length) {
    toast.error('请先维护配制工艺')
    return
  }
  if (!equipmentNo.value) {
    toast.error('请关联设备')
    return
  }
  if (!validatePhaseTimeRanges())
    return
  btnLoading.value = true
  try {
    const queryRange = resolveEsiQueryRange()
    const logs = unwrapList(await http.get<EsiItemLog[] | ApiResult<EsiItemLog[]>>('/mes/allEsiItemLog', {
      startTime: queryRange.startTime,
      endTime: queryRange.endTime,
      equipmentNo: equipmentNo.value,
    }))
    if (!logs.length) {
      toast.error('未查询到数采记录')
      return
    }
    if (!argsArray.value.length)
      await loadEquipmentArgs(equipmentNo.value)
    bringInEsiLogs({
      processArray,
      equipmentNo: equipmentNo.value,
      argsArray: argsArray.value,
      logs,
    })
    toast.success('已按分项区间带入数采数据')
    await refreshBalance()
    await loadParamCharts()
  }
  catch (err) {
    console.error('[mesLotDayLine makeUp] bring in esi logs failed', err)
    toast.error('带入数采数据失败')
  }
  finally {
    btnLoading.value = false
  }
}

const emptyProcess = async () => {
  if (btnLoading.value)
    return
  if (!processArray.length) {
    toast.error('暂无工艺详情')
    return
  }
  const modalRes = await uni.showModal({
    title: '清空',
    content: '确认清空已带入的数采实际值？工艺步骤会保留。',
  })
  if (!modalRes.confirm)
    return
  clearProcessActuals(processArray)
  await refreshBalance()
  toast.success('已清空数采数据')
}

const paramLabel = (label?: string) => {
  const unit = paramUnit(label)
  return unit ? `${label}(${unit})` : (label || '-')
}

let eventChannel: UniApp.EventChannel | null = null

onLoad((options) => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', applyDayLine)

  const id = resolvePageQueryParam(options as Record<string, unknown>, 'lotDayId')
    || resolvePageQueryParam(options as Record<string, unknown>, 'id')
  if (id)
    void loadDayLineById(id)
})

onUnload(() => {
  eventChannel?.off('init', applyDayLine)
  eventChannel = null
})
</script>

<template>
  <view class="page-wrap">
    <wd-datetime-picker
      v-model="phaseTimePickerValue"
      v-model:visible="showPhaseTimePicker"
      type="datetime"
      @confirm="onPhaseTimeConfirm"
    />

    <view class="section-card">
      <view class="section-head">
        <text class="section-title">基础信息</text>
        <text v-if="loading" class="section-hint">加载中...</text>
      </view>

      <view class="info-grid">
        <view class="info-item">
          <text class="info-label">批次号</text>
          <text class="info-value">{{ display.lotNo }}</text>
        </view>
        <view class="info-item">
          <text class="info-label">erp编码</text>
          <text class="info-value">{{ display.productNo }}</text>
        </view>
        <view class="info-item info-item--wide">
          <text class="info-label">品名</text>
          <text class="info-value">{{ display.productName }}</text>
        </view>

        <view class="info-item">
          <text class="info-label">实验室编号</text>
          <text class="info-value">{{ display.labCode }}</text>
        </view>
        <view class="info-item">
          <text class="info-label">配制量</text>
          <text class="info-value">{{ display.makeNums }}</text>
        </view>
        <view class="info-item">
          <text class="info-label">物料批</text>
          <text class="info-value">{{ display.lotCode }}</text>
        </view>

        <view class="info-item">
          <text class="info-label">主设备</text>
          <text class="info-value">{{ display.equipmentNo }}</text>
        </view>
        <view class="info-item">
          <text class="info-label">开始时间</text>
          <text class="info-value">{{ display.startTime }}</text>
        </view>
        <view class="info-item">
          <text class="info-label">结束时间</text>
          <text class="info-value">{{ display.endTime }}</text>
        </view>

        <view class="info-item info-item--full">
          <text class="info-label">备注</text>
          <text class="info-value">{{ display.remark }}</text>
        </view>
      </view>
    </view>

    <view class="section-card extra-card">
      <view class="section-head">
        <text class="section-title">上料记录</text>
        <text v-if="materialLogLoading" class="section-hint">加载中...</text>
      </view>
      <view v-if="!materialLogLoading && !materialLogList.length" class="empty-hint">
        暂无上料记录
      </view>
      <view v-else-if="materialLogList.length" class="simple-table">
        <view class="simple-head">
          <text class="th col-ml-item">品号</text>
          <text class="th col-ml-lot">批号</text>
          <text class="th col-ml-nums">数量</text>
          <text class="th col-ml-user">创建人</text>
          <text class="th col-ml-time">创建时间</text>
        </view>
        <view
          v-for="item in materialLogList"
          :key="String(item.id || `${item.itemCode}-${item.lotCode}`)"
          class="simple-row"
        >
          <text class="td col-ml-item">{{ item.itemCode || '-' }}</text>
          <text class="td col-ml-lot">{{ item.lotCode || '-' }}</text>
          <text class="td col-ml-nums">{{ displayNum(item.nums) }}</text>
          <text class="td col-ml-user">{{ item.createBy || '-' }}</text>
          <text class="td col-ml-time">{{ formatTime(item.createTime) }}</text>
        </view>
      </view>
    </view>

    <view class="section-card chart-card">
      <view class="section-head">
        <text class="section-title">数采曲线</text>
        <text v-if="chartLoading" class="section-hint">加载中...</text>
      </view>
      <view v-if="!chartLoading && !chartOptionsList.length" class="empty-hint">
        暂无可展示的数采参数曲线
      </view>
      <ChartGrid
        v-else-if="chartOptionsList.length"
        :options-list="chartOptionsList"
        :columns="3"
        height-class="h-280px w-full"
      />
    </view>

    <view class="section-card process-card">
      <view class="section-head">
        <text class="section-title">工艺详情</text>
        <view class="action-row">
          <wd-button size="small" :loading="btnLoading" :disabled="!processArray.length" @click="bringIn">
            带入数采数据
          </wd-button>
          <wd-button size="small" plain :loading="btnLoading" :disabled="!processArray.length" @click="emptyProcess">
            清空
          </wd-button>
        </view>
      </view>

      <view v-if="loading" class="empty-hint">
        加载中...
      </view>
      <view v-else-if="sopHint && !processArray.length" class="empty-hint">
        {{ sopHint }}
      </view>
      <scroll-view v-else-if="processArray.length" scroll-x class="table-scroll">
        <view class="table-inner">
          <view class="head-row">
            <view class="th col-phase">
              <text>主分项</text>
            </view>
            <text class="th col-sub">子分项</text>
            <text class="th col-mat">物料名称</text>
            <text class="th col-num">标准投料(kg)</text>
            <text class="th col-num">实际投料(kg)</text>
            <text class="th col-eq">设备</text>
            <text class="th col-desc">工艺描述</text>
            <text class="th col-param">参数</text>
            <text class="th col-std">标准中心值</text>
            <text class="th col-std">允差</text>
            <text class="th col-std">标准时长</text>
            <text class="th col-std">时长允差</text>
            <text class="th col-act">数值</text>
            <text class="th col-range">实际区间</text>
            <text class="th col-dur">累计时长(min)</text>
            <text class="th col-time">开始</text>
            <text class="th col-time">结束</text>
            <text class="th col-dur">区间时长(min)</text>
          </view>

          <view v-for="(item, index) in processArray" :key="index" class="phase-row">
            <view class="td col-phase phase-name">
              <text>{{ item.category || '-' }}</text>
            </view>

            <view class="mat-wrap">
              <view
                v-for="(m, mi) in item.materialArray"
                :key="mi"
                class="mat-row"
              >
                <text class="td col-sub">{{ m.subItem || '-' }}</text>
                <text class="td col-mat">{{ m.materialCode || '-' }}</text>
                <text class="td col-num">{{ m.makeNums ?? '-' }}</text>
                <text class="td col-num" :class="String(m.nums) === String(m.makeNums) ? 'is-ok' : 'is-err'">
                  {{ m.nums ?? '-' }}
                </text>
              </view>
              <view class="phase-time">
                <view class="phase-time-row" @click="openPhaseTimePicker(index, 'startTime')">
                  <text class="phase-time-label">开始</text>
                  <text class="phase-time-value">{{ formatTime(item.startTime) }}</text>
                </view>
                <view class="phase-time-row" @click="openPhaseTimePicker(index, 'endTime')">
                  <text class="phase-time-label">结束</text>
                  <text class="phase-time-value">{{ formatTime(item.endTime) }}</text>
                </view>
                <text class="phase-time-tip">修改后点「带入数采数据」按新区间重算</text>
              </view>
            </view>

            <view class="param-wrap">
              <view
                v-for="(eq, ei) in item.equipmentArgs"
                :key="ei"
              >
                <view
                  v-for="(p, pi) in eq.array"
                  :key="pi"
                  class="param-row"
                >
                  <text class="td col-eq">
                    {{ eq.equipmentNo || '-' }}
                    <text v-if="eq.equipmentNo === equipmentNo" class="main-tag">主</text>
                  </text>
                  <text class="td col-desc">{{ eq.process || '-' }}</text>
                  <text class="td col-param">{{ paramLabel(p.label) }}</text>
                  <text class="td col-std">{{ p.standVal ?? '-' }}</text>
                  <text class="td col-std">{{ p.diffVal ? `± ${p.diffVal}` : '' }}</text>
                  <text class="td col-std">{{ p.standTime ?? '-' }}</text>
                  <text class="td col-std">{{ p.diffTime ? `± ${p.diffTime}` : '' }}</text>
                  <text class="td col-act">{{ p.nums ?? '-' }}</text>
                  <text class="td col-range">{{ formatActualRange(p) }}</text>
                  <text class="td col-dur" :class="isDurationInRange(p) ? 'is-ok' : 'is-err'">
                    {{ formatDuration(p.duration) || '-' }}
                  </text>
                  <view class="td col-time time-col">
                    <text v-for="(sub, si) in p.array" :key="`s-${si}`">{{ formatTime(sub.startTime) }}</text>
                  </view>
                  <view class="td col-time time-col">
                    <text v-for="(sub, si) in p.array" :key="`e-${si}`">{{ formatTime(sub.endTime) }}</text>
                  </view>
                  <view class="td col-dur time-col">
                    <text v-for="(sub, si) in p.array" :key="`d-${si}`">{{ formatDuration(sub.duration) || '-' }}</text>
                  </view>
                </view>
              </view>
            </view>
          </view>
        </view>
      </scroll-view>
    </view>

    <view class="section-card extra-card">
      <view class="section-head">
        <text class="section-title">出料要求</text>
      </view>
      <view v-if="!clArray.length" class="empty-hint">
        暂无出料要求
      </view>
      <view v-else class="simple-table">
        <view class="simple-head">
          <text class="th col-cl-label">项目</text>
          <text class="th col-cl-req">要求</text>
          <text class="th col-cl-val">实际值</text>
        </view>
        <view v-for="(item, index) in clArray" :key="index" class="simple-row">
          <text class="td col-cl-label">{{ item.label }}</text>
          <text class="td col-cl-req">{{ item.requirements }}</text>
          <view class="td col-cl-val">
            <wd-picker
              v-if="item.type === 'select'"
              v-model="item.remark"
              :columns="item.options || []"
            />
            <wd-input
              v-else
              v-model="item.remark"
              type="textarea"
            />
          </view>
        </view>
      </view>
    </view>

    <view v-if="t0DisplayList.length" class="section-card extra-card">
      <view class="section-head">
        <text class="section-title">检验指标T0</text>
      </view>
      <view class="simple-table">
        <view class="simple-head">
          <text class="th col-t0">类型</text>
          <text class="th col-t0">检测项目</text>
          <text class="th col-t0">标准值</text>
          <text class="th col-t0">实际值</text>
        </view>
        <view v-for="item in t0DisplayList" :key="String(item.id || item.label)" class="simple-row">
          <text class="td col-t0">{{ item.type }}</text>
          <text class="td col-t0">{{ item.label }}</text>
          <text class="td col-t0">{{ item.standardVal }}</text>
          <text class="td col-t0">{{ item.actualVal ?? '-' }}</text>
        </view>
      </view>
    </view>

    <view class="section-card extra-card">
      <view class="section-head">
        <text class="section-title">物料平衡计算</text>
      </view>
      <view class="balance-grid">
        <view class="balance-item">
          <text class="info-label">出料量(kg)</text>
          <text class="info-value">{{ displayNum(balanceInfo.outNums) }}</text>
        </view>
        <view class="balance-item">
          <text class="info-label">取样量(kg)</text>
          <text class="info-value">{{ displayNum(balanceInfo.qyNums) }}</text>
        </view>
        <view class="balance-item">
          <text class="info-label">实际投料量合计(理论产量)(kg)</text>
          <text class="info-value">{{ displayNum(actualNums) }}</text>
        </view>
        <view class="balance-item">
          <text class="info-label">损耗量(kg)</text>
          <text class="info-value">{{ displayNum(balanceInfo.loss) }}</text>
        </view>
        <view class="balance-item">
          <text class="info-label">实际产量(kg)</text>
          <text class="info-value">{{ displayNum(balanceInfo.actualOutput) }}</text>
        </view>
        <view class="balance-item">
          <text class="info-label">物料平衡率标准范围</text>
          <text class="info-value">{{ balanceInfo.wlRateStandard || '-' }}</text>
        </view>
        <view class="balance-item">
          <text class="info-label">物料平衡率%</text>
          <text class="info-value">{{ displayPercent(balanceInfo.wlRate) }}</text>
        </view>
      </view>
      <view class="reason-wrap">
        <text class="info-label">原因分析</text>
        <wd-input
          v-model="wlReason"
          type="textarea"
          placeholder="物料平衡率超出标准范围时填写原因分析"
        />
      </view>
      <view class="balance-note">
        <view>1.损耗量=实际投料量合计-出料量-取样量，注：损耗量是计算得出包含设备附着与管路损耗量，蒸汽挥发量。</view>
        <view>2.实际投料量合计=理论产量(含工艺所需的预估挥发水1%-2%)</view>
        <view>3.实际产量=出料量+取样量(包含检测量+留样量)</view>
        <view>4.计算公式：物料平衡率%=(实际产量+损耗量)/理论产量*100%</view>
        <view>备注：同一天内使用同一乳化锅生产同一款产品，可以计算综合物料平衡率，计算值超出标准范围时，提交质量部门复核确认无潜在质量风险后进入下一工序。</view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page-wrap {
  min-height: 100%;
  padding: 24rpx;
  background: #f5f6f8;
  box-sizing: border-box;
}

.section-card {
  padding: 28rpx 32rpx 12rpx;
  border-radius: 16rpx;
  background: #ffffff;
  box-shadow: 0 4rpx 24rpx rgba(15, 23, 42, 0.04);
}

.process-card,
.chart-card,
.extra-card {
  margin-top: 20rpx;
  padding-bottom: 24rpx;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20rpx;
  padding-bottom: 16rpx;
  border-bottom: 1px solid #eef0f3;
}

.section-title {
  font-size: 32rpx;
  font-weight: 600;
  color: #1f2329;
}

.section-hint {
  font-size: 24rpx;
  color: #909399;
}

.action-row {
  display: flex;
  gap: 12rpx;
}

.info-grid {
  display: flex;
  flex-wrap: wrap;
  margin: 0 -12rpx;
}

.info-item {
  width: 33.333%;
  padding: 16rpx 12rpx 20rpx;
  box-sizing: border-box;
}

.info-item--wide,
.info-item--full {
  width: 33.333%;
}

.info-item--full {
  width: 100%;
}

.info-label {
  display: block;
  margin-bottom: 8rpx;
  font-size: 24rpx;
  color: #909399;
  line-height: 1.4;
}

.info-value {
  display: block;
  font-size: 28rpx;
  color: #303133;
  font-weight: 500;
  line-height: 1.5;
  word-break: break-all;
}

.empty-hint {
  padding: 40rpx 0;
  text-align: center;
  color: #909399;
  font-size: 26rpx;
}

.table-scroll {
  width: 100%;
}

.table-inner {
  min-width: 2680rpx;
  border: 1px solid #ebeef5;
}

.head-row,
.phase-row,
.mat-row,
.param-row,
.simple-head,
.simple-row {
  display: flex;
  align-items: stretch;
}

.head-row,
.simple-head {
  background: #f5f7fa;
}

.phase-row,
.simple-row {
  border-top: 1px solid #ebeef5;
}

.th,
.td {
  box-sizing: border-box;
  padding: 12rpx 8rpx;
  border-right: 1px solid #ebeef5;
  font-size: 22rpx;
  color: var(--wot-text-main, #303133);
  line-height: 1.4;
  word-break: break-all;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.th {
  font-weight: 600;
  color: var(--wot-text-secondary, #606266);
}

.th text,
.td text {
  color: inherit;
}

.col-phase { width: 120rpx; }
.col-sub { width: 120rpx; }
.col-mat { width: 160rpx; }
.col-num { width: 140rpx; }
.col-eq { width: 180rpx; }
.col-desc { width: 260rpx; }
.col-param { width: 160rpx; }
.col-std { width: 120rpx; }
.col-act { width: 120rpx; }
.col-range { width: 160rpx; }
.col-dur { width: 140rpx; }
.col-time { width: 260rpx; }
.col-cl-label { width: 160rpx; }
.col-cl-req { flex: 1; }
.col-cl-val { flex: 1; }
.col-t0 { flex: 1; }
.col-ml-item { flex: 1.2; }
.col-ml-lot { flex: 1.2; }
.col-ml-nums { width: 140rpx; }
.col-ml-user { width: 160rpx; }
.col-ml-time { flex: 1.6; }

.phase-name {
  background: #fafafa;
  font-weight: 600;
  color: var(--wot-text-main, #303133);
}

.mat-wrap {
  width: 560rpx;
  border-right: 1px solid #ebeef5;
}

.mat-row .td:last-child {
  border-right: none;
}

.param-wrap {
  flex: 1;
}

.param-row + .param-row,
.mat-row + .mat-row {
  border-top: 1px solid #ebeef5;
}

.phase-time {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  padding: 10rpx 12rpx;
  border-top: 1px solid #ebeef5;
  background: #fafbfc;
}

.phase-time-row {
  display: flex;
  align-items: center;
  gap: 8rpx;
  padding: 6rpx 8rpx;
  border-radius: 8rpx;
  background: #ffffff;
  border: 1px solid #e4e7ed;
}

.phase-time-label {
  flex-shrink: 0;
  font-size: 22rpx;
  color: #909399;
}

.phase-time-value {
  flex: 1;
  font-size: 22rpx;
  color: var(--wot-color-theme, #4d80f0);
  font-weight: 500;
  word-break: break-all;
}

.phase-time-tip {
  font-size: 20rpx;
  color: #c0c4cc;
  line-height: 1.4;
}

.main-tag {
  margin-left: 8rpx;
  color: #00afff;
}

.time-col {
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 8rpx;
}

.is-ok {
  color: #67c23a;
}

.is-err {
  color: #f56c6c;
}

.simple-table {
  border: 1px solid #ebeef5;
}

.simple-row .col-cl-val,
.simple-row .col-t0:last-child {
  display: block;
  text-align: left;
}

.balance-grid {
  display: flex;
  flex-wrap: wrap;
  margin: 0 -12rpx 12rpx;
}

.balance-item {
  width: 25%;
  padding: 12rpx;
  box-sizing: border-box;
}

.reason-wrap {
  margin-top: 8rpx;
}

.balance-note {
  margin-top: 16rpx;
  padding: 16rpx;
  background: #f8f9fb;
  border-radius: 12rpx;
  font-size: 22rpx;
  color: #606266;
  line-height: 1.7;
}

@media screen and (max-width: 900px) {
  .info-item,
  .info-item--wide,
  .balance-item {
    width: 50%;
  }
}

@media screen and (max-width: 600px) {
  .info-item,
  .info-item--wide,
  .balance-item {
    width: 100%;
  }
}
</style>
