<script setup lang="ts">
import type { FormSchema } from '@wot-ui/ui'
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { MesLot } from '@/types/production/mesLot'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import { zodAdapter } from '@wot-ui/ui'
import { onLoad } from '@dcloudio/uni-app'
import { z } from 'zod'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useManualTheme } from '@/composables/useManualTheme'
import http from '@/utils/request'
import { getOptionsLabel } from '@/utils/tools'

definePage({
  name: 'mesLotDayLineVerificationSave',
  style: {
    navigationBarTitleText: '生产批班次登记',
  },
})

interface AssignedTask {
  taskCode?: string
  lineNo?: string
  equipmentCode?: string
  productNo?: string
  productName?: string
  mb005?: string
  planStartTime?: string
  dayNightShift?: number | string
}

interface BcpRow {
  md003?: string
  mb002?: string
  md001?: string
  upperLimit?: string | number
  lowerLimit?: string | number
  unit?: string
  gravity?: string | number
}

interface DayLineForm {
  id?: number
  lotNo: string
  lineNo: string
  itemCode: string
  itemName: string
  workDate: string
  sailings: string
  netContent: string
  sampleNums: string
  defectiveNums: string
  remark: string
}

const toast = useGlobalToast()
const loading = useGlobalLoading()
const { currentThemeColor } = useManualTheme()

const shiftOptions: Options[] = [
  { value: '0', label: '白班' },
  { value: '1', label: '晚班' },
]
const bcpUnitOptions: Options[] = [
  { value: 'g', label: 'g' },
  { value: 'ml', label: 'ml' },
]

const btnLoading = ref(false)
const bcpSyncLoading = ref(false)
const showLotPicker = ref(false)
const showBcpUnitPicker = ref(false)
const bcpUnitPickerValue = ref('')
const formRef = ref()
const taskList = ref<AssignedTask[]>([])
const bcpArray = reactive<BcpRow[]>([])
const currentMesLot = reactive<MesLot>({})
const activeBcpRow = ref<BcpRow | null>(null)

const form = reactive<DayLineForm>({
  id: undefined,
  lotNo: '',
  lineNo: '',
  itemCode: '',
  itemName: '',
  workDate: '',
  sailings: '',
  netContent: '',
  sampleNums: '',
  defectiveNums: '',
  remark: '',
})

const syncIconColor = computed(() => (bcpSyncLoading.value ? '#bbb' : currentThemeColor.value.primary))
const shiftText = computed(() => getOptionsLabel(shiftOptions, form.sailings) || '-')
const hasLot = computed(() => !!form.lotNo.trim())

const schema: FormSchema = zodAdapter(
  z.object({
    lotNo: z.string().min(1, '请选择生产批'),
  }) as Parameters<typeof zodAdapter>[0],
)

const formatDateOnly = (date: Date) => {
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** 08:30 ~ 20:30 白班；20:30 ~ 次日 08:30 晚班，晚班跨日归属前一天。排产班次 1 白班、2 晚班。 */
const currentShift = () => {
  const now = new Date()
  const minutes = now.getHours() * 60 + now.getMinutes()
  if (minutes >= 20 * 60 + 30)
    return { workDate: formatDateOnly(now), dayNightShift: 2 }
  if (minutes < 8 * 60 + 30) {
    const prev = new Date(now)
    prev.setDate(prev.getDate() - 1)
    return { workDate: formatDateOnly(prev), dayNightShift: 2 }
  }
  return { workDate: formatDateOnly(now), dayNightShift: 1 }
}

const dateOnly = (value: unknown) => {
  const text = String(value ?? '').trim()
  const matched = text.match(/^(\d{4}-\d{2}-\d{2})/)
  if (matched)
    return matched[1]
  const time = new Date(text).getTime()
  return Number.isFinite(time) ? formatDateOnly(new Date(time)) : ''
}

const taskLineNo = (task: AssignedTask) => {
  const mb005 = String(task.mb005 ?? '').trim()
  const line = mb005 === '101' || mb005 === '103' ? task.equipmentCode : task.lineNo
  return String(line ?? '').trim()
}

const lotOptions = computed(() => {
  const options = taskList.value.map((task) => {
    const lotNo = String(task.taskCode ?? '').trim()
    const name = String(task.productName ?? '').trim()
    const code = String(task.productNo ?? '').trim()
    const extra = name || code ? ` (${name || '-'}/${code || '-'})` : ''
    return { value: lotNo, label: `${lotNo}${extra}` }
  })
  if (form.lotNo && !options.some(item => item.value === form.lotNo))
    options.unshift({ value: form.lotNo, label: form.lotNo })
  return options
})

const parseOptionalNumber = (value: unknown) => {
  const text = String(value ?? '').trim()
  if (!text)
    return undefined
  const num = Number(text)
  return Number.isFinite(num) ? num : undefined
}

const resetMesLot = () => {
  Object.keys(currentMesLot).forEach(key => delete (currentMesLot as Record<string, unknown>)[key])
  bcpArray.length = 0
}

const buildBcpArray = async (erpCode: string) => {
  const code = String(erpCode ?? '').trim()
  if (!code)
    return
  const bomRes = await http.get<ApiResult<any[]>>(`/e10/getBomByErpCode/${code}`)
  if (bomRes.code !== 200 || !bomRes.data)
    return
  for (const item of bomRes.data) {
    if (item.mb005 !== '103')
      continue
    const md003 = String(item.md003 ?? '').trim()
    const md001 = String(item.md001 ?? '').trim()
    if (bcpArray.some(row => String(row.md003 ?? '').trim() === md003 && String(row.md001 ?? '').trim() === md001))
      continue
    const row: BcpRow = {
      md003,
      mb002: item.mb002,
      md001,
      upperLimit: undefined,
      lowerLimit: undefined,
      unit: '单位',
      gravity: undefined,
    }
    const sopRes = await http.get<ApiResult<any>>('/sop/gzl/getByParams/', { md003, md001 }, { skipLoading: true })
    if (sopRes.code === 200 && sopRes.data) {
      row.upperLimit = sopRes.data.upperLimit
      row.lowerLimit = sopRes.data.lowerLimit
      row.unit = sopRes.data.unit || row.unit
    }
    bcpArray.push(row)
  }
}

const loadMesLot = async (lotNo: string) => {
  const trimmed = lotNo.trim()
  resetMesLot()
  if (!trimmed)
    return
  try {
    const res = await http.get<ApiResult<MesLot>>(`/production/mesLotActual/getByLotNo/${trimmed}`)
    if (res?.code !== 200 || !res.data)
      return
    Object.assign(currentMesLot, res.data)
    if (currentMesLot.bcpArray) {
      bcpArray.push(...JSON.parse(currentMesLot.bcpArray))
      return
    }
    await buildBcpArray(currentMesLot.productNo || form.itemCode)
  }
  catch (error) {
    console.error('[mesLotDayLine] load mes lot failed', error)
  }
}

const applyTask = async (task: AssignedTask) => {
  form.lotNo = String(task.taskCode ?? '').trim()
  form.lineNo = taskLineNo(task)
  form.itemCode = String(task.productNo ?? '').trim()
  form.itemName = String(task.productName ?? '').trim()
  form.workDate = dateOnly(task.planStartTime)
  form.sailings = Number(task.dayNightShift) === 2 ? '1' : '0'
  await loadMesLot(form.lotNo)
}

const fetchAssignedTasks = async () => {
  const shift = currentShift()
  taskList.value = []
  try {
    const res = await http.get<ApiResult<AssignedTask[]>>('/plan/task/dayShiftLots', {
      planDate: shift.workDate,
      dayNightShift: shift.dayNightShift,
    }, { skipLoading: true })
    const list = Array.isArray(res) ? res : res?.data || []
    taskList.value = list.filter(task => String(task.taskCode ?? '').trim())
  }
  catch (error) {
    console.error('[mesLotDayLine] load assigned tasks failed', error)
    toast.error('生产批加载失败')
  }
}

const handleLotChange = async (payload?: { value?: string | number | boolean }) => {
  const lotNo = String(payload?.value ?? form.lotNo ?? '').trim()
  const task = taskList.value.find(item => String(item.taskCode ?? '').trim() === lotNo)
  if (!task) {
    form.lotNo = lotNo
    return
  }
  await applyTask(task)
}

const openBcpUnitPicker = (row: BcpRow) => {
  activeBcpRow.value = row
  bcpUnitPickerValue.value = row.unit ?? ''
  showBcpUnitPicker.value = true
}

const handleBcpUnitConfirm = () => {
  if (activeBcpRow.value)
    activeBcpRow.value.unit = bcpUnitPickerValue.value
  activeBcpRow.value = null
}

const saveBcpArray = async () => {
  const id = currentMesLot.id
  if (!id || !bcpArray.length)
    return true
  try {
    const bcpJson = JSON.stringify(bcpArray)
    const res = await http.put<ApiResult<any>>('/production/mesLot', { id, bcpArray: bcpJson })
    if (res?.code === 200) {
      currentMesLot.bcpArray = bcpJson
      return true
    }
    toast.error(res?.msg || '半成品灌装量保存失败')
    return false
  }
  catch (error) {
    console.error('[mesLotDayLine] save bcp failed', error)
    toast.error('半成品灌装量保存失败')
    return false
  }
}

const syncBcpToSop = async () => {
  for (const row of bcpArray) {
    const md003 = String(row.md003 ?? '').trim()
    const md001 = String(row.md001 ?? '').trim()
    if (!md003 || !md001)
      continue
    const res = await http.put<ApiResult<any>>('/sop/gzl/asyncSopGzl', {
      md003,
      md001,
      mb002: row.mb002 ?? '',
      upperLimit: parseOptionalNumber(row.upperLimit) ?? null,
      lowerLimit: parseOptionalNumber(row.lowerLimit) ?? null,
      unit: row.unit,
    })
    if (res?.code !== 200) {
      toast.error(res?.msg || `灌装量标准同步失败(${md003})`)
      return false
    }
  }
  return true
}

const handleBcpSync = async () => {
  if (bcpSyncLoading.value)
    return
  if (!bcpArray.length) {
    toast.error('暂无半成品灌装量数据')
    return
  }
  bcpSyncLoading.value = true
  try {
    if (!(await saveBcpArray()))
      return
    if (!(await syncBcpToSop()))
      return
    toast.success('同步成功')
  }
  catch (error) {
    console.error('[mesLotDayLine] sync bcp failed', error)
    toast.error('灌装量标准同步失败')
  }
  finally {
    bcpSyncLoading.value = false
  }
}

const init = async (id: number) => {
  loading.loading('加载中...')
  try {
    const res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (res.code !== 200 || !res.data)
      return
    const data = res.data
    Object.assign(form, {
      id: data.id,
      lotNo: data.lotNo || '',
      lineNo: data.lineNo || '',
      itemCode: data.itemCode || data.productNo || '',
      itemName: data.itemName || data.productName || '',
      workDate: dateOnly(data.workDate),
      sailings: String(data.sailings ?? ''),
      netContent: data.netContent ?? '',
      sampleNums: data.sampleNums ?? '',
      defectiveNums: data.defectiveNums ?? '',
      remark: data.remark || '',
    })
    await loadMesLot(form.lotNo)
  }
  finally {
    loading.close()
  }
}

const submit = async () => {
  const formRes = await formRef.value?.validate?.()
  if (!formRes?.valid)
    return
  if (!form.lineNo || !form.workDate || !form.sailings) {
    toast.error('请选择今天班次内指派的生产批')
    return
  }

  btnLoading.value = true
  try {
    const payload: MesLotDayLine = {
      id: form.id,
      lotNo: form.lotNo,
      lineNo: form.lineNo,
      itemCode: form.itemCode,
      itemName: form.itemName,
      workDate: form.workDate,
      sailings: form.sailings,
      netContent: parseOptionalNumber(form.netContent),
      sampleNums: parseOptionalNumber(form.sampleNums),
      defectiveNums: parseOptionalNumber(form.defectiveNums),
      remark: form.remark,
    }
    const res = form.id
      ? await http.put<ApiResult<any>>('/production/mesLotDayLine', payload)
      : await http.post<ApiResult<any>>('/production/mesLotDayLine', payload)
    if (res.code !== 200) {
      toast.error(res.msg || '提交失败')
      return
    }
    if (!currentMesLot.id)
      await loadMesLot(form.lotNo)
    if (!(await saveBcpArray()))
      return
    toast.success({
      msg: form.id ? '修改成功' : '新增成功',
      closed() {
        uni.$emit('refreshMesLotDayLineVerification')
        uni.navigateBack()
      },
    })
  }
  finally {
    btnLoading.value = false
  }
}

onLoad((options) => {
  void fetchAssignedTasks()
  const id = Number(options?.id)
  if (Number.isFinite(id) && id > 0)
    void init(id)
})
</script>

<template>
  <wd-select-picker
    v-model="form.lotNo"
    v-model:visible="showLotPicker"
    type="radio"
    title="生产批"
    :columns="lotOptions"
    @confirm="handleLotChange"
  />
  <wd-select-picker
    v-model="bcpUnitPickerValue"
    v-model:visible="showBcpUnitPicker"
    type="radio"
    :columns="bcpUnitOptions"
    @confirm="handleBcpUnitConfirm"
  />

  <wd-form ref="formRef" :model="form" :schema="schema" :title-width="110">
    <wd-form-item
      title="生产批"
      prop="lotNo"
      required
      is-link
      :value="form.lotNo"
      @click="showLotPicker = true"
    />
    <wd-form-item title="班次">
      {{ shiftText }}
    </wd-form-item>
    <wd-form-item title="日期">
      {{ form.workDate || '-' }}
    </wd-form-item>
    <wd-form-item title="产线">
      {{ form.lineNo || '-' }}
    </wd-form-item>
    <wd-form-item title="品号">
      {{ form.itemCode || '-' }}
    </wd-form-item>
    <wd-form-item title="品名">
      {{ form.itemName || '-' }}
    </wd-form-item>
    <wd-form-item title="净含量">
      <wd-input v-model="form.netContent" placeholder="请输入净含量" />
    </wd-form-item>
    <wd-form-item title="取样数量">
      <wd-input v-model="form.sampleNums" type="digit" placeholder="请输入取样数量" />
    </wd-form-item>
    <wd-form-item title="不良数量">
      <wd-input v-model="form.defectiveNums" type="digit" placeholder="请输入不良数量" />
    </wd-form-item>
    <wd-form-item title="备注">
      <wd-textarea v-model="form.remark" placeholder="请输入备注" />
    </wd-form-item>
  </wd-form>

  <view v-if="hasLot && bcpArray.length" class="bcp-section">
    <view class="bcp-title-row">
      <text class="bcp-title">
        半成品灌装量
      </text>
      <view
        class="bcp-sync-btn"
        :class="{ 'bcp-sync-btn--loading': bcpSyncLoading }"
        :style="{ backgroundColor: `${currentThemeColor.primary}1A` }"
        @click="handleBcpSync"
      >
        <wd-icon name="refresh" size="16px" :color="syncIconColor" />
      </view>
    </view>
    <wd-table :data="bcpArray">
      <wd-table-column prop="md003" label="半成品" align="center" :width="100" />
      <wd-table-column prop="md001" label="裸品" align="center" :width="100" />
      <wd-table-column prop="upperLimit" label="上限" align="center" :width="160">
        <template #value="{ row }">
          <view class="bcp-limit-cell">
            <wd-input v-model="row.upperLimit" type="digit" />
            <text class="bcp-unit" :style="{ color: currentThemeColor.primary }" @click="openBcpUnitPicker(row)">
              {{ row.unit || '单位' }}
            </text>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="lowerLimit" label="下限" align="center" :width="120">
        <template #value="{ row }">
          <view class="bcp-limit-cell">
            <wd-input v-model="row.lowerLimit" type="digit" />
            <text class="bcp-unit-readonly">
              {{ row.unit }}
            </text>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="gravity" label="比重" align="center" :width="100">
        <template #value="{ row }">
          <wd-input v-model="row.gravity" type="digit" />
        </template>
      </wd-table-column>
    </wd-table>
  </view>

  <view class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submit">
      提交
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.bcp-section {
  margin-top: 24rpx;
  padding: 0 24rpx 160rpx;
}

.bcp-title-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-bottom: 12rpx;
}

.bcp-title {
  font-size: 28rpx;
  color: var(--wot-text-secondary, #888);
}

.bcp-sync-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40rpx;
  height: 40rpx;
  border-radius: 8rpx;
}

.bcp-sync-btn--loading {
  opacity: 0.6;
  pointer-events: none;
}

.bcp-limit-cell {
  display: flex;
  align-items: center;
  gap: 8rpx;
}

.bcp-unit {
  min-width: 56rpx;
  font-size: 24rpx;
}

.bcp-unit-readonly {
  min-width: 56rpx;
  font-size: 24rpx;
  color: var(--wot-text-secondary, #888);
}

.bottom-btn {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16rpx 24rpx 32rpx;
  background: var(--wot-bg, #fff);
  z-index: 10;
}
</style>
