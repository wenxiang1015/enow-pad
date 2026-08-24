<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { ProductionProcessVerification } from '@/types/production/processVerification'
import type { WorkReportForm } from '@/types/production/workReportForm'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useAuthStore } from '@/store/authStore'
import http from '@/utils/request'
import { formatDurationHours } from '@/utils/number'
import { resolvePageQueryId, resolvePageQueryParam } from '@/utils/pageContext'

definePage({
  name: 'workReportSave',
  style: {
    navigationBarTitleText: '报工登记',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const authStore = useAuthStore()
const btnLoading = ref(false)
const prodStartMs = ref(Number.NaN)
const startTimeStr = ref('')
const modalNowMs = ref(Date.now())
let modalTicker: ReturnType<typeof setInterval> | null = null

const form = reactive<WorkReportForm>({
  id: undefined,
  equipmentNo: '',
  lotNo: '',
  lotId: undefined,
  verificationId: undefined,
  itemCode: '',
  itemName: '',
  batchNumber: '',
  workerReport: '',
  reportedQuantity: '',
  productionDuration: '',
  startTime: '',
})

const stopModalTicker = () => {
  if (modalTicker) {
    clearInterval(modalTicker)
    modalTicker = null
  }
}

const parseDateTimeSafe = (input: unknown): number => {
  if (input === null || input === undefined)
    return Number.NaN
  if (input instanceof Date)
    return input.getTime()
  if (typeof input === 'number')
    return Number.isFinite(input) ? input : Number.NaN
  const raw = String(input).trim()
  if (!raw)
    return Number.NaN
  if (/^\d+$/.test(raw)) {
    const ts = Number(raw)
    return Number.isFinite(ts) ? ts : Number.NaN
  }
  const normalized = raw.includes(' ') ? raw.replace(' ', 'T') : raw
  return new Date(normalized).getTime()
}

const REST_DAY_SEGMENTS: { sh: number, sm: number, eh: number, em: number }[] = [
  { sh: 11, sm: 30, eh: 12, em: 0 },
  { sh: 16, sm: 30, eh: 17, em: 0 },
  { sh: 2, sm: 0, eh: 3, em: 0 },
]

const restOverlapMs = (rangeStart: number, rangeEnd: number): number => {
  if (!Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeEnd <= rangeStart)
    return 0
  let overlap = 0
  const iter = new Date(rangeStart)
  iter.setHours(0, 0, 0, 0)
  const last = new Date(rangeEnd)
  last.setHours(0, 0, 0, 0)
  while (iter.getTime() <= last.getTime()) {
    const y = iter.getFullYear()
    const m = iter.getMonth()
    const d = iter.getDate()
    for (const seg of REST_DAY_SEGMENTS) {
      const winS = new Date(y, m, d, seg.sh, seg.sm, 0, 0).getTime()
      const winE = new Date(y, m, d, seg.eh, seg.em, 0, 0).getTime()
      const os = Math.max(rangeStart, winS)
      const oe = Math.min(rangeEnd, winE)
      if (oe > os)
        overlap += oe - os
    }
    iter.setDate(iter.getDate() + 1)
  }
  return overlap
}

const effectiveWorkMsToMinute = (rangeStart: number, rangeEnd: number): number => {
  if (!Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeEnd <= rangeStart)
    return 0
  const raw = rangeEnd - rangeStart
  const rest = restOverlapMs(rangeStart, rangeEnd)
  const eff = Math.max(0, raw - rest)
  return Math.floor(eff / 60000) * 60000
}

const effectiveWorkHours = (rangeStart: number, rangeEnd: number): number => {
  return effectiveWorkMsToMinute(rangeStart, rangeEnd) / 3600000
}

const formatDurationHoursDecimal = (hours: number): string => {
  if (!Number.isFinite(hours) || hours <= 0)
    return '—'
  return formatDurationHours(hours)
}

const computeMetrics = (nowMs: number) => {
  const startMs = prodStartMs.value
  const startStr = startTimeStr.value
  const effProdHours =
    Number.isFinite(startMs) && Number.isFinite(nowMs) && nowMs > startMs
      ? effectiveWorkHours(startMs, nowMs)
      : Number.NaN
  return { startMs, startStr, effProdHours }
}

const durationDisplay = computed(() => {
  if (form.id && form.productionDuration)
    return formatDurationHoursDecimal(Number(form.productionDuration))
  const start = prodStartMs.value
  const now = modalNowMs.value
  if (!Number.isFinite(start))
    return '未找到检验确认记录起始时间'
  if (!Number.isFinite(now) || now <= start)
    return '—'
  return formatDurationHoursDecimal(effectiveWorkHours(start, now))
})

const applyVerificationContext = async (item: ProductionProcessVerification) => {
  if (!item?.id)
    return
  const nickName = String(authStore.user?.nickName ?? '').trim()
  Object.assign(form, {
    id: undefined,
    equipmentNo: item.equipmentNo || '',
    lotNo: item.lotNo || '',
    lotId: item.lotId,
    verificationId: item.id,
    itemCode: item.itemCode || '',
    itemName: item.itemName || '',
    batchNumber: item.batchNumber || '',
    workerReport: nickName,
    reportedQuantity: '',
    productionDuration: '',
    startTime: String(item.createTime ?? '').trim(),
  })
  prodStartMs.value = parseDateTimeSafe(item.createTime)
  startTimeStr.value = String(item.createTime ?? '').trim()
  modalNowMs.value = Date.now()
  stopModalTicker()
  modalTicker = setInterval(() => {
    modalNowMs.value = Date.now()
  }, 30000)
}

const loadRecordById = async (id: number) => {
  loading.loading('加载中...')
  try {
    const res = await http.get<ApiResult<WorkReportForm>>(`/sc/workReport/${id}`)
    if (res.code !== 200 || !res.data) {
      toast.error(res.msg || '加载报工记录失败')
      return
    }
    Object.assign(form, res.data)
    prodStartMs.value = parseDateTimeSafe(res.data.startTime)
    startTimeStr.value = String(res.data.startTime ?? '').trim()
    stopModalTicker()
  }
  catch (err) {
    console.error('[workReport save] load record failed', err)
    toast.error('加载报工记录失败')
  }
  finally {
    loading.close()
  }
}

const loadVerificationById = async (id: number) => {
  loading.loading('加载中...')
  try {
    const res = await http.get<ApiResult<ProductionProcessVerification>>(`/production/verification/${id}`)
    if (res.code === 200 && res.data)
      await applyVerificationContext(res.data)
    else
      toast.error(res.msg || '加载生产过程信息失败')
  }
  catch (err) {
    console.error('[workReport save] load verification failed', err)
    toast.error('加载生产过程信息失败')
  }
  finally {
    loading.close()
  }
}

const submitForm = async () => {
  const raw = String(form.reportedQuantity ?? '').trim()
  if (!raw) {
    toast.error('请填写报工数量')
    return
  }
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) {
    toast.error('请输入有效的报工数量')
    return
  }
  const nickName = String(authStore.user?.nickName ?? '').trim()
  if (!nickName) {
    toast.error('用户信息异常，请重新登录')
    return
  }
  if (!form.equipmentNo || !form.lotNo || !form.batchNumber) {
    toast.error('报工信息不完整')
    return
  }

  btnLoading.value = true
  try {
    if (form.id) {
      const res = await http.put<ApiResult<unknown>>('/sc/workReport/update', {
        ...form,
        reportedQuantity: n,
        workerReport: nickName,
      })
      if (res.code === 200) {
        toast.success('保存成功')
        uni.$emit('refreshWorkReport')
        uni.navigateBack()
      }
      else {
        toast.error(res.msg || '保存失败')
      }
      return
    }

    const nowMs = Date.now()
    const metrics = computeMetrics(nowMs)
    if (!Number.isFinite(metrics.startMs) || !metrics.startStr || !form.verificationId) {
      toast.error('未找到检验确认记录，无法报工')
      return
    }
    if (!Number.isFinite(metrics.effProdHours) || metrics.effProdHours <= 0) {
      toast.error('生产时长无效，请稍后重试')
      return
    }

    const payload: WorkReportForm = {
      equipmentNo: form.equipmentNo,
      lotNo: form.lotNo,
      itemCode: form.itemCode,
      itemName: form.itemName,
      lotId: form.lotId,
      verificationId: form.verificationId,
      batchNumber: form.batchNumber,
      workerReport: nickName,
      reportedQuantity: n,
      startTime: metrics.startStr,
      productionDuration: metrics.effProdHours,
    }

    const res = await http.post<ApiResult<unknown>>('/sc/workReport/insert', payload)
    if (res.code === 200) {
      toast.success('报工成功')
      uni.$emit('refreshWorkReport')
      uni.navigateBack()
    }
    else {
      toast.error(res.msg || '报工失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

onLoad((options) => {
  const recordId = resolvePageQueryId(options as Record<string, unknown>)
  if (recordId) {
    void loadRecordById(recordId)
    return
  }
  
  const verificationId = resolvePageQueryParam(options as Record<string, unknown>, 'verificationId')
  if (verificationId)
    void loadVerificationById(verificationId)
})

onUnload(() => {
  stopModalTicker()
})
</script>

<template>
  <wd-form :model="form" :title-width="110">
    <wd-form-item title="生产线">
      {{ form.equipmentNo || '-' }}
    </wd-form-item>
    <wd-form-item title="生产批">
      {{ form.lotNo || '-' }}
    </wd-form-item>
    <wd-form-item title="品号">
      {{ form.itemCode || '-' }}
    </wd-form-item>
    <wd-form-item title="品名">
      {{ form.itemName || '-' }}
    </wd-form-item>
    <wd-form-item title="批号">
      {{ form.batchNumber || '-' }}
    </wd-form-item>
    <wd-form-item title="报工人">
      {{ form.workerReport || '-' }}
    </wd-form-item>
    <wd-form-item title="报工数量" prop="reportedQuantity">
      <wd-input
        v-model="form.reportedQuantity"
        type="digit"
        placeholder="请输入报工数量"
      />
    </wd-form-item>
    <wd-form-item title="生产时长">
      {{ durationDisplay }}
    </wd-form-item>
    <wd-form-item v-if="form.startTime" title="开始时间">
      {{ form.startTime }}
    </wd-form-item>
  </wd-form>

  <view class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submitForm">
      {{ form.id ? '保存' : '提交' }}
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.bottom-btn {
  margin-top: 40rpx;
  padding: 0 24rpx 40rpx;
}
</style>
