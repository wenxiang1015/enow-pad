<script setup lang="ts">
import type { FormSchema } from '@wot-ui/ui'
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { ApsProductionLine } from '@/types/plan/apsProductionLine'
import type { ApsProductionTask } from '@/types/plan/apsProductionTask'
import type { MesLot } from '@/types/production/mesLot'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { E10Lot } from '@/types/qc/e10Lot'
import { zodAdapter } from '@wot-ui/ui'
import { z } from 'zod'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useManualTheme } from '@/composables/useManualTheme'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useAuthStore } from '@/store/authStore'
import http from '@/utils/request'
import { formatDateParam, getOptionsLabel } from '@/utils/tools'

definePage({
  name: 'mesLotDayLineVerificationSave',
  style: {
    navigationBarTitleText: '生产批班次登记',
  },
})

interface ScRow {
  equipmentNo?: string
  lotNo?: string
  productNo?: string
  productName?: string
}

interface DayLineForm {
  id?: number
  lineNo: string
  lotNo: string
  itemCode: string
  itemName: string
  lotId: string
  lotCode: string
  workDate: string
  sailings: string
  netContent: string
  standardCapacity: string
  standardNums?: number
  personNums?: number
  sampleNums: string | number
  defectiveNums: string | number
  remark: string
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

const toast = useGlobalToast()
const loading = useGlobalLoading()
const authStore = useAuthStore()
const { currentThemeColor } = useManualTheme()
const bcpSyncLoading = ref(false)
const syncIconColor = computed(() => (bcpSyncLoading.value ? '#bbb' : currentThemeColor.value.primary))
const btnLoading = ref(false)
const formRef = ref()
const scList = ref<ScRow[]>([])
const lineList = ref<ApsProductionLine[]>([])
const e10LotList = ref<E10Lot[]>([])
const bcpArray = reactive<BcpRow[]>([])
const bomArray = reactive<any[]>([])
const currentMesLot = reactive<MesLot>({})
const activeBcpRow = ref<BcpRow | null>(null)

const showEquipmentPicker = ref(false)
const showLotPicker = ref(false)
const showBatchPicker = ref(false)
const showShiftPicker = ref(false)
const showWorkDatePicker = ref(false)
const showBcpUnitPicker = ref(false)
const bcpUnitPickerValue = ref<string>('')
/** 从列表行新增：生产线、生产批、报工日期、班次不可改 */
const fieldsLocked = ref(false)

const shiftOptions: Options[] = [
  { value: '0', label: '白班' },
  { value: '1', label: '晚班' },
]

const formatDateOnly = (date: Date) => {
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** 08:30 ~ 20:30 为白班；20:30 ~ 次日 08:30 为晚班（晚班跨日归属前一天） */
const inferAttributionFromNow = (): { workDate: string, sailings: '0' | '1' } => {
  const now = new Date()
  const minutes = now.getHours() * 60 + now.getMinutes()
  const dayShiftStart = 8 * 60 + 30
  const nightShiftStart = 20 * 60 + 30

  if (minutes >= nightShiftStart)
    return { workDate: formatDateOnly(now), sailings: '1' }
  if (minutes < dayShiftStart) {
    const prev = new Date(now)
    prev.setDate(prev.getDate() - 1)
    return { workDate: formatDateOnly(prev), sailings: '1' }
  }
  return { workDate: formatDateOnly(now), sailings: '0' }
}

const bcpUnitOptions: Options[] = [
  { value: 'g', label: 'g' },
  { value: 'ml', label: 'ml' },
]

const form = reactive<DayLineForm>({
  id: undefined,
  lineNo: '',
  lotNo: '',
  itemCode: '',
  itemName: '',
  lotId: '',
  lotCode: '',
  workDate: '',
  sailings: '',
  netContent: '',
  standardCapacity: '',
  standardNums: undefined,
  personNums: undefined,
  sampleNums: '',
  defectiveNums: '',
  remark: '',
})

const hasSelection = computed(
  () => !!String(form.lineNo ?? '').trim() && !!String(form.lotNo ?? '').trim(),
)

const shiftText = computed(() => getOptionsLabel(shiftOptions, String(form.sailings ?? '')))
const workDateText = computed(() => formatDateParam(form.workDate))
const batchText = computed(() => {
  const lot = e10LotList.value.find(item => Number(item.id) === Number(form.lotId))
  return lot?.lotCode || ''
})

const isFilled = (value: unknown) => value !== '' && value !== null && value !== undefined
//检验>0
const getLotIdForSave = (value: unknown): number | null => {
  const id = Number(value)
  return Number.isFinite(id) && id > 0 ? id : null
}

const isValidLotId = (value: unknown) => getLotIdForSave(value) != null

const schema: FormSchema = zodAdapter(
  z.object({
    lineNo: z.string().min(1, '请选择生产线'),
    lotNo: z.string().min(1, '请选择生产批'),
    lotId: z.union([z.string(), z.number()]).refine(isValidLotId, '请选择物料批'),
    workDate: z.union([z.string(), z.number()]).refine(isFilled, '请选择报工日期'),
    sailings: z.union([z.string(), z.number()]).refine(isFilled, '请选择班次'),
  }) as Parameters<typeof zodAdapter>[0],
)

const buildOptions = (values: string[]) => {
  const set = new Set<string>()
  values.forEach((value) => {
    const text = String(value ?? '').trim()
    if (text)
      set.add(text)
  })
  return Array.from(set).map(value => ({ label: value, value }))
}

const buildLotOptionText = (row: ScRow) => {
  const lotNo = String(row.lotNo ?? '').trim()
  const productName = String(row.productName ?? '').trim()
  const productNo = String(row.productNo ?? '').trim()
  if (productName || productNo)
    return `${lotNo} (${productName || '-'}/${productNo || '-'})`
  return lotNo
}

const equipmentOptions = computed(() => {
  return buildOptions(lineList.value.map(item => String(item.lineNo ?? '')))
})

const lotOptions = computed(() => {
  const lotMap = new Map<string, string>()
  scList.value.forEach((row) => {
    const lotNo = String(row.lotNo ?? '').trim()
    if (!lotNo || lotMap.has(lotNo))
      return
    lotMap.set(lotNo, buildLotOptionText(row))
  })
  return Array.from(lotMap.entries()).map(([value, label]) => ({ value, label }))
})

const batchOptions = computed(() => {
  const idSet = new Set<number>()
  const options: Options[] = []
  e10LotList.value.forEach((item) => {
    const id = Number(item.id)
    const code = String(item.lotCode ?? '').trim()
    if (!id || !code || idSet.has(id))
      return
    idSet.add(id)
    options.push({ label: code, value: String(id) })
  })
  return options
})

const syncProductInfo = () => {
  const lotNo = String(form.lotNo ?? '').trim()
  const exact = scList.value.find(
    item => item.equipmentNo === form.lineNo && item.lotNo === lotNo,
  )
  const row = exact ?? scList.value.find(item => item.lotNo === lotNo)
  form.itemCode = row?.productNo || ''
  form.itemName = row?.productName || ''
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

const buildBcpArrayByErpCode = async (erpCode: string) => {
  const bomRes = await http.get<ApiResult<any[]>>(`/e10/getBomByErpCode/${erpCode}`)
  if (bomRes.code === 200 && bomRes.data) {
    bomArray.length = 0
    bomArray.push(...bomRes.data)
    for (const item of bomArray) {
      if (item.mb005 === '103') {
        const md003 = item.md003
        const md001 = item.md001
        const duplicate = bcpArray.some(
          row =>
            String(row.md003 ?? '').trim() === String(md003 ?? '').trim()
            && String(row.md001 ?? '').trim() === String(md001 ?? '').trim(),
        )
        if (duplicate)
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
        const sopGzlRes = await http.get<ApiResult<any>>('/sop/gzl/getByParams/', { md003, md001 }, { skipLoading: true })
        if (sopGzlRes.code === 200 && sopGzlRes.data) {
          const sopGzl = sopGzlRes.data
          row.upperLimit = sopGzl.upperLimit
          row.lowerLimit = sopGzl.lowerLimit
          row.unit = sopGzl.unit
        }
        bcpArray.push(row)
      }
    }
  }
}

const validateBcpArray = (): boolean => {
  if (!bcpArray.length)
    return true

  // if (bcpArray.length === 1) {
  //   const fieldLabels: Record<string, string> = {
  //     md003: '半成品',
  //     mb002: '品名',
  //     md001: '裸品',
  //     upperLimit: '上限',
  //     lowerLimit: '下限',
  //     unit: '单位',
  //     gravity: '比重',
  //   }
  //   const numericFields = new Set(['upperLimit', 'lowerLimit', 'gravity'])
  //   for (const row of bcpArray) {
  //     const md003 = String(row.md003 ?? '').trim()
  //     for (const [field, label] of Object.entries(fieldLabels)) {
  //       const txt = String((row as Record<string, unknown>)[field] ?? '').trim()
  //       if (!txt) {
  //         toast.error(md003 ? `请完善半成品(${md003})的${label}` : `请完善半成品灌装量的${label}`)
  //         return false
  //       }
  //       if (numericFields.has(field) && !Number.isFinite(Number(txt))) {
  //         toast.error(md003 ? `半成品(${md003})的${label}格式不正确` : `半成品灌装量的${label}格式不正确`)
  //         return false
  //       }
  //     }
  //   }
  // }

  return true
}

const saveBcpArrayToMesLot = async (): Promise<boolean> => {
  const id = currentMesLot.id
  if (!id || !bcpArray.length)
    return true
  if (!validateBcpArray())
    return false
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
  catch (err) {
    console.error('[mesLotDayLine] bcpArray 保存失败', err)
    toast.error('半成品灌装量保存失败')
    return false
  }
}

const normalizeBcpLimitForSubmit = (val: unknown): number | null => {
  const txt = String(val ?? '').trim()
  if (!txt)
    return null
  const num = Number(txt)
  return Number.isFinite(num) ? num : null
}

const syncBcpArrayToSopGzl = async (): Promise<boolean> => {
  if (!bcpArray.length)
    return true
  try {
    for (const row of bcpArray) {
      const md003 = String(row.md003 ?? '').trim()
      const md001 = String(row.md001 ?? '').trim()
      if (!md003 || !md001)
        continue

      const res = await http.put<ApiResult<any>>('/sop/gzl/asyncSopGzl', {
        md003,
        md001,
        mb002: row.mb002 ?? '',
        upperLimit: normalizeBcpLimitForSubmit(row.upperLimit),
        lowerLimit: normalizeBcpLimitForSubmit(row.lowerLimit),
        unit: row.unit,
      })
      if (res?.code !== 200) {
        toast.error(res?.msg || `灌装量标准同步失败(${md003})`)
        return false
      }
    }
    return true
  }
  catch (err) {
    console.error('[mesLotDayLine] bcpArray 同步失败', err)
    toast.error('灌装量标准同步失败')
    return false
  }
}

const handleBcpSyncToSopGzl = async () => {
  if (bcpSyncLoading.value)
    return
  if (!bcpArray.length) {
    toast.error('暂无半成品灌装量数据')
    return
  }
  bcpSyncLoading.value = true
  try {
    if (!(await saveBcpArrayToMesLot()))
      return
    if (!(await syncBcpArrayToSopGzl()))
      return
    toast.success('同步成功')
  }
  finally {
    bcpSyncLoading.value = false
  }
}

const resetMesLotState = () => {
  Object.keys(currentMesLot).forEach((key) => {
    delete (currentMesLot as Record<string, unknown>)[key]
  })
  bcpArray.length = 0
  bomArray.length = 0
}

const loadMesLotByLotNo = async (lotNo: string) => {
  const trimmed = String(lotNo ?? '').trim()
  if (!trimmed) {
    resetMesLotState()
    return
  }
  try {
    const res = await http.get<ApiResult<MesLot>>(`/production/mesLotActual/getByLotNo/${trimmed}`)
    if (res?.code === 200 && res?.data) {
      resetMesLotState()
      Object.assign(currentMesLot, res.data)
      if (currentMesLot.bcpArray) {
        bcpArray.push(...JSON.parse(currentMesLot.bcpArray))
      }
      else {
        await buildBcpArrayByErpCode(currentMesLot.productNo ?? form.itemCode ?? '')
      }
    }
  }
  catch (err) {
    console.error('[mesLotDayLine] 获取 MES Lot 失败', err)
  }
}

const resolveTaskLineNo = (item: ApsProductionTask) => {
  const mb005 = String(item.mb005 ?? '').trim()
  const line = mb005 === '101' || mb005 === '103'
    ? item.equipmentCode
    : item.lineNo
  return String(line ?? '').trim()
}

const fetchLineList = async () => {
  try {
    const res = await http.get<ApiResult<ApsProductionLine[]>>('/plan/line/all', undefined, { skipLoading: true })
    const list = Array.isArray(res) ? res : res?.data || []
    lineList.value = list.filter(item => String(item.lineNo ?? '').trim())
  }
  catch (err) {
    console.error('[mesLotDayLine] 获取生产线失败', err)
  }
}

const fetchScList = async () => {
  try {
    const planDate = workDateText.value || formatDateOnly(new Date())
    const res = await http.get<ApiResult<ApsProductionTask[]>>('/plan/task/dayOptions', {
      planDate,
    }, { skipLoading: true })
    const list = Array.isArray(res) ? res : res?.data || []
    scList.value = list
      .map(item => ({
        equipmentNo: resolveTaskLineNo(item),
        lotNo: String(item.taskCode ?? '').trim(),
        productNo: item.productNo || '',
        productName: item.productName || '',
      }))
      .filter(item => item.equipmentNo && item.lotNo)
  }
  catch (err) {
    console.error('[mesLotDayLine] 获取生产批失败', err)
  }
}

const fetchBatchOptions = async () => {
  const lotNo = String(form.lotNo ?? '').trim()
  e10LotList.value = []
  if (!lotNo)
    return
  try {
    const res = await http.get<any>('/qc/e10Lot/all', { lotNo }, { skipLoading: true })
    e10LotList.value = Array.isArray(res) ? res : res?.data || []
  }
  catch (err) {
    console.error('[mesLotDayLine] 获取批号失败', err)
  }
}

const handleBatchChange = (payload?: { value?: string | number | boolean }) => {
  const picked = payload?.value
  if (picked !== undefined && picked !== null && picked !== '')
    form.lotId = String(picked)
  const lot = e10LotList.value.find(item => Number(item.id) === Number(form.lotId))
  if (!lot)
    return
  form.lotId = String(lot.id)
  form.lotCode = lot.lotCode || ''
}

const applyDefaultBatch = () => {
  const currentId = Number(form.lotId)
  const optionIds = new Set(batchOptions.value.map(item => Number(item.value)))
  if (Number.isFinite(currentId) && currentId > 0 && optionIds.has(currentId))
    return
  form.lotId = String(batchOptions.value[0]?.value ?? '')
  handleBatchChange()
}

const fetchStandardInfo = async () => {
  const lotNo = String(form.lotNo ?? '').trim()
  const productNo = String(form.itemCode ?? '').trim()
  if (!lotNo || !productNo)
    return
  try {
    const res = await http.get<ApiResult<Record<string, any>>>('/production/mesLotDayLine/verification/standardInfo', {
      lotNo,
      productNo,
    }, { skipLoading: true })
    if (res.code !== 200 || !res.data)
      return
    const info = res.data
    if (!form.standardCapacity)
      form.standardCapacity = String(info.standardCapacity ?? info.standard_capacity ?? '')
    if (form.standardNums === undefined || form.standardNums === null)
      form.standardNums = info.standardNums ?? info.standard_nums
    if (form.personNums === undefined || form.personNums === null)
      form.personNums = info.personNums ?? info.actualHeadcount ?? info.actual_headcount
  }
  catch (err) {
    console.error('[mesLotDayLine] 获取标准信息失败', err)
  }
}

const handleEquipmentChange = async () => {
  syncProductInfo()
  await fetchStandardInfo()
}

const handleLotChange = async () => {
  syncProductInfo()
  await fetchBatchOptions()
  applyDefaultBatch()
  await fetchStandardInfo()
  await loadMesLotByLotNo(form.lotNo ?? '')
}

const navigateToLotSave = () => {
  const lotNo = String(form.lotNo ?? '').trim()
  if (!lotNo) {
    toast.error('请先选择生产批')
    return
  }
  uni.navigateTo({
    url: '/pagesProd/mesLot/lot/save',
    success: (res) => {
      res.eventChannel.emit('initItem', lotNo)
    },
  })
}

const init = async (id: number) => {
  if (!id)
    return
  loading.loading('加载中...')
  try {
    const res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (res.code !== 200 || !res.data)
      return

    Object.assign(form, {
      id: res.data.id,
      lineNo: res.data.lineNo || '',
      lotNo: res.data.lotNo || '',
      itemCode: res.data.itemCode || '',
      itemName: res.data.itemName || '',
      lotId: (() => {
        const id = getLotIdForSave(res.data.lotId)
        return id != null ? String(id) : ''
      })(),
      lotCode: res.data.lotCode || '',
      workDate: res.data.workDate || '',
      sailings: String(res.data.sailings ?? '0'),
      netContent: res.data.netContent ?? '',
      standardCapacity: res.data.standardCapacity || '',
      standardNums: res.data.standardNums,
      personNums: res.data.personNums,
      sampleNums: res.data.sampleNums ?? '',
      defectiveNums: res.data.defectiveNums ?? '',
      remark: res.data.remark || '',
    })

    await Promise.all([fetchLineList(), fetchScList()])
    await fetchBatchOptions()
    await loadMesLotByLotNo(form.lotNo ?? '')
  }
  finally {
    loading.close()
  }
}

const parseOptionalNumber = (value: unknown) => {
  if (value === null || value === undefined || value === '')
    return undefined
  const num = Number(value)
  return Number.isFinite(num) ? num : undefined
}

const submit = async () => {
  const formRes = await formRef.value?.validate?.()
  if (!formRes?.valid)
    return

  handleBatchChange()
  const lotIdForSave = getLotIdForSave(form.lotId)
  if (lotIdForSave == null) {
    toast.error('请选择物料批')
    return
  }
  const nickName = String(authStore.user?.nickName ?? '').trim()
  if (!nickName) {
    toast.error('用户信息异常，请重新登录')
    return
  }

  btnLoading.value = true
  try {
    if (!(await saveBcpArrayToMesLot()))
      return

    const payload: MesLotDayLine = {
      ...form,
      lotId: lotIdForSave,
      sailings: String(form.sailings),
      workDate: workDateText.value,
      standardNums: parseOptionalNumber(form.standardNums),
      personNums: parseOptionalNumber(form.personNums),
      sampleNums: parseOptionalNumber(form.sampleNums),
      defectiveNums: parseOptionalNumber(form.defectiveNums),
      netContent: parseOptionalNumber(form.netContent),
    }

    const res = form.id
      ? await http.put<ApiResult<any>>('/production/mesLotDayLine', payload)
      : await http.post<ApiResult<any>>('/production/mesLotDayLine', payload)

    if (res.code === 200) {
      toast.success({
        msg: form.id ? '修改成功' : '新增成功',
        closed() {
          uni.$emit('refreshMesLotDayLineVerification')
          uni.navigateBack()
        },
      })
    }
    else {
      toast.error(res.msg || '提交失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

const refreshBatchOptions = async () => {
  await fetchBatchOptions()
  applyDefaultBatch()
}

const bootstrapNewForm = async () => {
  const defaults = inferAttributionFromNow()
  form.workDate = defaults.workDate
  form.sailings = defaults.sailings
  await Promise.all([fetchLineList(), fetchScList()])
}

const openLinePicker = () => {
  if (fieldsLocked.value)
    return
  showEquipmentPicker.value = true
}

const openLotPicker = () => {
  if (fieldsLocked.value)
    return
  showLotPicker.value = true
}

const openWorkDatePicker = () => {
  if (fieldsLocked.value)
    return
  showWorkDatePicker.value = true
}

const openShiftPicker = () => {
  if (fieldsLocked.value)
    return
  showShiftPicker.value = true
}

const applyLockedPreset = async (options: Record<string, string | undefined>) => {
  fieldsLocked.value = true
  form.lineNo = String(options.lineNo ?? '').trim()
  form.lotNo = String(options.lotNo ?? '').trim()
  form.workDate = String(options.workDate ?? '').trim()
  form.sailings = String(options.sailings ?? '').trim()
  form.itemCode = String(options.itemCode ?? '').trim()
  form.itemName = String(options.itemName ?? '').trim()
  form.lotId = ''
  form.lotCode = ''
  if (!form.itemCode) {
    await fetchScList()
    syncProductInfo()
  }
  await fetchBatchOptions()
  await fetchStandardInfo()
  await loadMesLotByLotNo(form.lotNo)
}

onLoad((options) => {
  uni.$on('refreshMesLot', refreshBatchOptions)

  const id = Number(options?.id)
  if (Number.isFinite(id) && id > 0) {
    void init(id)
    return
  }

  const lotNo = String(options?.lotNo ?? '').trim()
  const lineNo = String(options?.lineNo ?? '').trim()
  if (lotNo && lineNo) {
    void applyLockedPreset(options as Record<string, string | undefined>)
    return
  }

  void bootstrapNewForm()
})

onUnload(() => {
  uni.$off('refreshMesLot', refreshBatchOptions)
})
</script>

<template>
  <wd-select-picker
    v-model="form.lineNo"
    v-model:visible="showEquipmentPicker"
    type="radio"
    filterable
    title="生产线"
    filter-placeholder="搜索生产线"
    :columns="equipmentOptions"
    @confirm="handleEquipmentChange"
  />
  <wd-select-picker
    v-model="form.lotNo"
    v-model:visible="showLotPicker"
    type="radio"
    filterable
    title="生产批"
    filter-placeholder="搜索生产批/品名/品号"
    :columns="lotOptions"
    @confirm="handleLotChange"
  />
  <wd-select-picker
    v-model="form.lotId"
    v-model:visible="showBatchPicker"
    type="radio"
    :columns="batchOptions"
    @confirm="handleBatchChange"
  />
  <wd-select-picker
    v-model="form.sailings"
    v-model:visible="showShiftPicker"
    type="radio"
    :columns="shiftOptions"
  />
  <wd-select-picker
    v-model="bcpUnitPickerValue"
    v-model:visible="showBcpUnitPicker"
    type="radio"
    :columns="bcpUnitOptions"
    @confirm="handleBcpUnitConfirm"
  />
  <wd-datetime-picker
    v-model="form.workDate"
    v-model:visible="showWorkDatePicker"
    type="date"
  />

  <wd-form ref="formRef" :model="form" :schema="schema" :title-width="110">
    <wd-form-item
      title="生产线"
      prop="lineNo"
      required
      :is-link="!fieldsLocked"
      :value="form.lineNo"
      @click="openLinePicker"
    />
    <wd-form-item
      title="生产批"
      prop="lotNo"
      required
      :is-link="!fieldsLocked"
      :value="form.lotNo"
      @click="openLotPicker"
    />
    <wd-form-item title="品号">
      {{ form.itemCode || '-' }}
    </wd-form-item>
    <wd-form-item title="品名">
      {{ form.itemName || '-' }}
    </wd-form-item>
    <wd-form-item title="物料批" prop="lotId" required>
      <view class="inline-row">
        <view class="inline-select" @click="showBatchPicker = true">
          <text>{{ batchText || '请选择物料批' }}</text>
        </view>
        <wd-icon name="plus" :color="currentThemeColor.primary" size="22px" @click="navigateToLotSave" />
      </view>
    </wd-form-item>
    <wd-form-item
      title="报工日期"
      prop="workDate"
      required
      :is-link="!fieldsLocked"
      :value="workDateText"
      @click="openWorkDatePicker"
    />
    <wd-form-item
      title="班次"
      prop="sailings"
      required
      :is-link="!fieldsLocked"
      :value="shiftText"
      @click="openShiftPicker"
    />
    <wd-form-item title="净含量">
      <wd-input v-model="form.netContent" placeholder="请输入净含量" />
    </wd-form-item>
    <wd-form-item title="标准产能">
      {{ form.standardCapacity || '-' }}
    </wd-form-item>
    <wd-form-item title="标准人数">
      {{ form.standardNums ?? '-' }}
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

  <view v-if="hasSelection && bcpArray.length" class="bcp-section">
    <view class="bcp-title-row">
      <text class="bcp-title">
        半成品灌装量
      </text>
      <view
        class="bcp-sync-btn"
        :class="{ 'bcp-sync-btn--loading': bcpSyncLoading }"
        :style="{ backgroundColor: `${currentThemeColor.primary}1A` }"
        @click="handleBcpSyncToSopGzl"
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
.inline-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.inline-select {
  flex: 1;
  min-height: 64rpx;
  display: flex;
  align-items: center;
  color: var(--wot-text-main, #333);
}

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
