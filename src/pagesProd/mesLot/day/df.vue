<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { MesLot } from '@/types/production/mesLot'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { ProductionTemplate } from '@/types/production/productionTemplate'
import type { E10Lot } from '@/types/qc/e10Lot'
import dayjs from 'dayjs'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useAuthStore } from '@/store/authStore'
import http from '@/utils/request'

const toast = useGlobalToast()
const authStore = useAuthStore()
definePage({
  name: 'mesLotDayLineDf',
  style: {
    navigationBarTitleText: '',
  },
})
class DfItemEntity {
  type?: 0
  options?: Options[] = []
  label?: string
  value?: string | number
  standard?: string
  condition?: string
  subLabel?: string
  remark?: string
}

interface SimpleFileItem {
  name: string
  url: string
}

const showConclusionPicker = ref(false)
const showFinalConclusionPicker = ref(false)
const showBcpPicker = ref(false)
const showEquipmentPicker = ref(false)
const currentEquipmentGroup = ref<{ equipmentNo?: string }>({ equipmentNo: '' })
const currentEquipmentNo = computed({
  get: () => currentEquipmentGroup.value.equipmentNo ?? '',
  set: (val: string | number) => {
    currentEquipmentGroup.value.equipmentNo = String(val)
  },
})
const radioFlag = ref(true)
const loading = useGlobalLoading()
const btnLoading = ref(false)
const form = reactive<any>({
  opUser: '',
  opTime: '',
  auditUser: '',
  auditTime: '',
  conclusion: '',
  rejectReason: '',
  md003: '',
  md001: '',
  unit: '',
  upperLimit: '',
  lowerLimit: '',
  gravity: '',
  boxUpperLimit: '',
  boxCenterValue: '',
  boxLowerLimit: '',
  boxGrossWeight: '',
  packQty: '',
  containerBatchImgs: '',
  boxBatchImgs: '',
  finalConclusion: '',
  remark: '',
  type: 0,
})
const mesLotDayLine = reactive<MesLotDayLine>({})
const itemArray = reactive<DfItemEntity[]>([])
const jhlArray = reactive<any[]>([])
const jhlGroup = reactive<any[]>([])
const bcpArray = reactive<any[]>([])
const equipmentList = reactive<any[]>([])
const jhlTypeSegmentOptions = ['通标', '客标']
const currentMaterialLot = reactive<E10Lot>({})
const typeOptions = [
  { label: '开线', value: 'open' },
  { label: '首件', value: 'first' },
  { label: '清线', value: 'close' },
]
const conclusionOptions: Options[] = [
  { label: '符合', value: '符合' },
  { label: '不符合', value: '不符合' },
]
const hgOptions: Options[] = [
  { label: '合格', value: '合格' },
  { label: '不合格', value: '不合格' },
]
const currentType = ref<string>('')
const currentOptions = reactive<Options[]>([])
const currentRow = ref<DfItemEntity>(new DfItemEntity())
const currentKey = ref<string>('value')
const auditFlag = ref(false)
const isAuditMode = computed(() => auditFlag.value)

const bcpOptions = computed(() => {
  return bcpArray.map(item => ({
    label: item.mb002 ? `${item.md003} (${item.mb002})` : String(item.md003 ?? ''),
    value: item.md003,
  }))
})

const equipmentOptions = computed(() => {
  return equipmentList.map(item => ({
    label: item.name ? `${item.name}(${item.assetCode})` : String(item.assetCode ?? item.code ?? ''),
    value: item.assetCode ?? item.code,
  }))
})

const getJhlGroupEquipmentDisplay = (equipmentNo?: string) => {
  if (!equipmentNo)
    return '请选择设备'
  return equipmentOptions.value.find(item => item.value === equipmentNo)?.label ?? equipmentNo
}

const applyBcpSelection = (md003: string | number | undefined) => {
  if (!md003) {
    form.md001 = ''
    form.unit = ''
    form.upperLimit = ''
    form.lowerLimit = ''
    form.gravity = ''
    return
  }
  const item = bcpArray.find(row => row.md003 === md003)
  if (!item) {
    form.md001 = ''
    form.unit = ''
    form.upperLimit = ''
    form.lowerLimit = ''
    form.gravity = ''
    return
  }
  form.md001 = item.md001
  form.unit = item.unit
  form.upperLimit = item.upperLimit
  form.lowerLimit = item.lowerLimit
  form.gravity = item.gravity
}

const tryAutoSelectBcp = () => {
  if (bcpArray.length !== 1 || form.md003)
    return
  const md003 = bcpArray[0]?.md003
  if (!md003)
    return
  form.md003 = md003
  applyBcpSelection(md003)
}

const currentTypeLabel = computed(() => {
  return typeOptions.find(item => item.value === currentType.value)?.label ?? '生产过程控制'
})

const selectOptions = (row: Record<string, any>, options: Options[] = conclusionOptions, type: number = 1, key: string = 'value') => {
  currentKey.value = key
  for (const item of options) { // 模板里面的数据只有label
    item.value = item.label
  }
  currentRow.value = row
  if (options) {
    currentOptions.length = 0
    currentOptions.push(...options)
  }
  if (type === 1) {
    radioFlag.value = true
  }
  else {
    radioFlag.value = false
  }
  showConclusionPicker.value = true
}
type MesLotDayLineJsonKey = 'openJson' | 'firstJson' | 'closeJson'

const getMesLotDayLineJsonKey = (type: string): MesLotDayLineJsonKey => {
  const keyMap: Record<string, MesLotDayLineJsonKey> = {
    open: 'openJson',
    first: 'firstJson',
    close: 'closeJson',
  }
  return keyMap[type] ?? 'openJson'
}

const parseImageUrls = (value?: string): SimpleFileItem[] => {
  if (!value?.trim())
    return []
  let urls: string[] = []
  if (value.startsWith('[')) {
    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) {
        urls = parsed.map(item => (typeof item === 'string' ? item : String(item?.url || ''))).filter(Boolean)
      }
    }
    catch {
      urls = value.split(',').map(item => item.trim()).filter(Boolean)
    }
  }
  else {
    urls = value.split(',').map(item => item.trim()).filter(Boolean)
  }
  return urls.map((url, index) => ({
    name: url.split('/').pop() || `image_${index}`,
    url,
  }))
}

const containerBatchImgsList = computed({
  get: () => parseImageUrls(form.containerBatchImgs),
  set: (val: SimpleFileItem[]) => {
    form.containerBatchImgs = val.map(item => item.url).filter(Boolean).join(',')
  },
})

const boxBatchImgsList = computed({
  get: () => parseImageUrls(form.boxBatchImgs),
  set: (val: SimpleFileItem[]) => {
    form.boxBatchImgs = val.map(item => item.url).filter(Boolean).join(',')
  },
})

const resetFirstFormExtra = () => {
  form.md003 = ''
  form.md001 = ''
  form.unit = ''
  form.upperLimit = ''
  form.lowerLimit = ''
  form.gravity = ''
  form.boxUpperLimit = ''
  form.boxCenterValue = ''
  form.boxLowerLimit = ''
  form.boxGrossWeight = ''
  form.packQty = ''
  form.containerBatchImgs = ''
  form.boxBatchImgs = ''
  form.finalConclusion = ''
  form.remark = ''
  form.type = 0
}

const loadFirstFormExtra = (json: any) => {
  form.md003 = json.md003 ?? ''
  form.md001 = json.md001 ?? ''
  form.unit = json.unit ?? ''
  form.upperLimit = json.upperLimit ?? ''
  form.lowerLimit = json.lowerLimit ?? ''
  form.gravity = json.gravity ?? ''
  form.boxUpperLimit = json.boxUpperLimit ?? ''
  form.boxCenterValue = json.boxCenterValue ?? ''
  form.boxLowerLimit = json.boxLowerLimit ?? ''
  form.boxGrossWeight = json.boxGrossWeight ?? ''
  form.packQty = json.packQty ?? ''
  form.containerBatchImgs = json.containerBatchImgs || ''
  form.boxBatchImgs = json.boxBatchImgs || ''
  form.finalConclusion = json.finalConclusion || ''
  form.remark = json.remark || ''
  form.type = json.type ?? 0
}

const computeGzlRow = (row: any) => {
  const values = Object.keys(row)
    .filter(key => key.startsWith('c_'))
    .map(key => row[key])
    .filter(value => value !== '' && value !== null && value !== undefined)
    .map(value => Number(value))
    .filter(value => !Number.isNaN(value))

  if (!values.length) {
    row.max = undefined
    row.min = undefined
    row.avg = undefined
    return
  }

  row.max = Math.max(...values)
  row.min = Math.min(...values)
  row.avg = Number((values.reduce((sum, current) => sum + current, 0) / values.length).toFixed(2))
}

const createJhlGroupDataRow = (index: number) => {
  const count = Number(currentMaterialLot.gzlCount || 0)
  const row: any = { label: `${index}#` }
  for (let i = 0; i < count; i++) {
    row[`c_${i}`] = undefined
  }
  return row
}

const createJhlGroupItem = () => ({
  equipmentNo: '',
  jhlArray: [createJhlGroupDataRow(1)],
})

const renumberJhlGroupRows = (group: any) => {
  group.jhlArray.forEach((row: any, index: number) => {
    row.label = `${index + 1}#`
  })
}

const addJhlGroup = () => {
  jhlGroup.push(createJhlGroupItem())
}

const jhlTypeSegment = computed({
  get: () => (Number(form.type) === 1 ? '客标' : '通标'),
  set: (val: string) => {
    form.type = val === '客标' ? 1 : 0
    if (form.type === 1 && !jhlGroup.length)
      addJhlGroup()
  },
})

const removeJhlGroup = (index: number) => {
  jhlGroup.splice(index, 1)
}

const addJhlGroupDataRow = (groupIndex: number) => {
  const group = jhlGroup[groupIndex]
  if (!group)
    return
  group.jhlArray.push(createJhlGroupDataRow(group.jhlArray.length + 1))
}

const removeJhlGroupDataRow = (groupIndex: number, rowIndex: number) => {
  const group = jhlGroup[groupIndex]
  if (!group?.jhlArray?.length)
    return
  group.jhlArray.splice(rowIndex, 1)
  renumberJhlGroupRows(group)
}

const handleJhlGroupInput = (row: any, colIndex: number) => {
  const key = `c_${colIndex}`
  const num = Number(row[key])
  if (Number.isNaN(num)) {
    row[key] = undefined
  }
  else {
    row[key] = Number(num.toFixed(2))
  }
}

const restoreJhlGroup = (array: any[]) => {
  jhlGroup.length = 0
  const count = Number(currentMaterialLot.gzlCount || 0)
  for (const item of array) {
    const group: any = {
      equipmentNo: item.equipmentNo ?? '',
      jhlArray: [],
    }
    const sourceRows = item.jhlArray?.length ? item.jhlArray : [{}]
    sourceRows.forEach((sourceRow: any, index: number) => {
      const row: any = { label: sourceRow.label ?? `${index + 1}#` }
      for (let i = 0; i < count; i++) {
        const key = `c_${i}`
        const val = sourceRow[key]
        row[key] = val !== undefined && val !== null ? val : undefined
      }
      group.jhlArray.push(row)
    })
    if (!group.jhlArray.length)
      group.jhlArray.push(createJhlGroupDataRow(1))
    jhlGroup.push(group)
  }
}

const openJhlGroupEquipmentPicker = (groupIndex: number) => {
  if (isAuditMode.value)
    return
  currentEquipmentGroup.value = jhlGroup[groupIndex]
  showEquipmentPicker.value = true
}

const loadEquipmentList = async () => {
  const list: any[] = await http.get('/production/equipment/all')
  equipmentList.length = 0
  if (list?.length)
    equipmentList.push(...list)
}

const computeGzlColumn = (colIndex: number) => {
  const bwRow = jhlArray.find(i => i.value === 'bw')
  const gwRow = jhlArray.find(i => i.value === 'gw')
  const nwRow = jhlArray.find(i => i.value === 'nw')
  const vRow = jhlArray.find(i => i.value === 'v')
  const key = `c_${colIndex}`

  const bw = Number(bwRow?.[key])
  const gw = Number(gwRow?.[key])

  let computedNw: number | undefined
  if (!Number.isNaN(bw) && !Number.isNaN(gw))
    computedNw = Number((gw - bw).toFixed(2))

  if (nwRow)
    nwRow[key] = computedNw

  const gravity = Number(form.gravity)
  if (vRow) {
    if (computedNw !== undefined && !Number.isNaN(gravity) && gravity !== 0)
      vRow[key] = Number((computedNw / gravity).toFixed(2))
    else
      vRow[key] = undefined
  }

  for (const row of jhlArray)
    computeGzlRow(row)
}

const handleGzlInput = (row: any, colIndex: number) => {
  const key = `c_${colIndex}`
  const num = Number(row[key])
  if (Number.isNaN(num)) {
    row[key] = undefined
  }
  else {
    row[key] = Number(num.toFixed(2))
  }
  computeGzlColumn(colIndex)
}

const buildJhlArray = () => {
  const gzlTypeArray = [
    { label: '毛重', value: 'gw' },
    { label: '瓶重', value: 'bw' },
    { label: '净重', value: 'nw' },
    { label: '体积', value: 'v' },
  ]
  jhlArray.length = 0
  const count = Number(currentMaterialLot.gzlCount || 0)
  for (const item of gzlTypeArray) {
    const o: any = {
      label: item.label,
      value: item.value,
      min: undefined,
      max: undefined,
      avg: undefined,
    }
    for (let i = 0; i < count; i++) {
      o[`c_${i}`] = undefined
    }
    jhlArray.push(o)
  }
}

const restoreJhlArray = (array: any[]) => {
  jhlArray.length = 0
  jhlArray.push(...array.map(item => ({ ...item })))
}

const initMesLot = async () => {
  if (!mesLotDayLine.lotNo)
    return

  const mesLotRes: ApiResult<MesLot> = await http.get(`/production/mesLot/getByLotNo/${mesLotDayLine.lotNo}`)
  if (mesLotRes.code === 200 && mesLotRes.data) {
    bcpArray.length = 0
    if (mesLotRes.data.bcpArray)
      bcpArray.push(...JSON.parse(mesLotRes.data.bcpArray))
  }
}

const initMaterialLot = async () => {
  if (!mesLotDayLine.lotNo)
    return

  const e10LotRes: ApiResult<E10Lot> = await http.get('/qc/e10Lot/getByParams', {
    lotNo: mesLotDayLine.lotNo,
    lotCode: mesLotDayLine.lotCode,
  })
  if (e10LotRes.code === 200 && e10LotRes.data)
    Object.assign(currentMaterialLot, e10LotRes.data)
}

const init = async (obj: any) => {
  auditFlag.value = !!obj.auditFlag
  currentType.value = obj.type
  uni.setNavigationBarTitle({ title: currentTypeLabel.value })
  loading.loading('加载中...')
  if (currentType.value === 'first') {
    resetFirstFormExtra()
    jhlArray.length = 0
    jhlGroup.length = 0
    bcpArray.length = 0
    Object.keys(currentMaterialLot).forEach(key => delete (currentMaterialLot as any)[key])
  }
  let savedJhlArray: any[] | null = null
  let savedJhlGroup: any[] | null = null
  const res: ApiResult<MesLotDayLine> = await http.get(`/production/mesLotDayLine/${obj.id}`)
  if (res.code === 200 && res.data) {
    const data: MesLotDayLine = res.data
    Object.assign(mesLotDayLine, data)
    const jsonKey = getMesLotDayLineJsonKey(currentType.value)
    const currentJson = (data as Record<string, any>)[jsonKey]
    if (currentJson) {
      const json = JSON.parse(currentJson)
      form.opUser = json.opUser || ''
      form.opTime = json.opTime || ''
      form.auditUser = json.auditUser || ''
      form.auditTime = json.auditTime || ''
      form.conclusion = json.conclusion || ''
      form.rejectReason = json.rejectReason || ''
      itemArray.length = 0
      itemArray.push(...json.array.map((item: any) => Object.assign(new DfItemEntity(), item)))
      if (currentType.value === 'first') {
        loadFirstFormExtra(json)
        if (json.jhlArray?.length)
          savedJhlArray = json.jhlArray
        if (json.jhlGroup?.length)
          savedJhlGroup = json.jhlGroup
      }
    }
    else {
      const templateRes: ApiResult<ProductionTemplate> = await http.get(`/production/template/${obj.type}`)
      if (templateRes.code === 200 && templateRes.data) {
        const templateData: ProductionTemplate = templateRes.data
        const tempArray = JSON.parse(templateData.itemArray)
        itemArray.length = 0
        itemArray.push(...tempArray.map((item: any) => Object.assign(new DfItemEntity(), item)))
      }
    }
    if (currentType.value === 'first') {
      await initMaterialLot()
      await initMesLot()
      await loadEquipmentList()
      tryAutoSelectBcp()
      if (savedJhlArray?.length) {
        restoreJhlArray(savedJhlArray)
      }
      else {
        buildJhlArray()
      }
      if (savedJhlGroup?.length) {
        restoreJhlGroup(savedJhlGroup)
      }
      else if (Number(form.type) === 1) {
        addJhlGroup()
      }
    }
  }
  loading.close()
}
const submit = async () => {
  if (isAuditMode.value)
    return
  const jsonForm: any = Object.assign({}, form)
  jsonForm.opUser = authStore.user?.nickName ?? ''
  jsonForm.opTime = dayjs().format('YYYY-MM-DD HH:mm:ss')
  jsonForm.array = itemArray
  if (currentType.value === 'first') {
    jsonForm.jhlArray = jhlArray
    jsonForm.jhlGroup = jhlGroup
  }

  try {
    btnLoading.value = true
    const res: ApiResult<any> = await http.put('/production/mesLotDayLine', {
      id: mesLotDayLine.id,
      [`${currentType.value}Json`]: JSON.stringify(jsonForm),
    })

    if (res.code === 200) {
      toast.success({
        msg: '提交成功',
        closed() {
          uni.navigateBack().then(() => {
            uni.$emit('refreshMesLotDay')
          })
        },
      })
    }
    else {
      toast.error(res.msg)
    }
  }
  catch (error) {
    console.log(error)
  }
  finally {
    btnLoading.value = false
  }
}
const audit = async (conclusion: string) => {
  if (!isAuditMode.value)
    return
  if (conclusion === '不符合' && !form.rejectReason?.trim()) {
    toast.warning({ msg: '请填写拒绝原因' })
    return
  }
  const jsonForm: any = Object.assign({}, form)
  jsonForm.conclusion = conclusion
  jsonForm.auditUser = authStore.user?.nickName ?? ''
  jsonForm.auditTime = dayjs().format('YYYY-MM-DD HH:mm:ss')
  jsonForm.opUser = jsonForm.opUser || authStore.user?.nickName || ''
  jsonForm.opTime = jsonForm.opTime || dayjs().format('YYYY-MM-DD HH:mm:ss')
  jsonForm.array = itemArray
  if (currentType.value === 'first') {
    jsonForm.jhlArray = jhlArray
    jsonForm.jhlGroup = jhlGroup
  }

  try {
    btnLoading.value = true
    const res: ApiResult<any> = await http.put('/production/mesLotDayLine', {
      id: mesLotDayLine.id,
      [`${currentType.value}Json`]: JSON.stringify(jsonForm),
    })

    if (res.code === 200) {
      toast.success({
        msg: '审核成功',
        closed() {
          uni.navigateBack().then(() => {
            uni.$emit('refreshMesLotDay')
          })
        },
      })
    }
    else {
      toast.error(res.msg)
    }
  }
  catch (error) {
    console.log(error)
  }
  finally {
    btnLoading.value = false
  }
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
  <wd-select-picker
    v-model="currentRow[currentKey as keyof DfItemEntity] as string | number | boolean | (string | number | boolean)[]"
    v-model:visible="showConclusionPicker"
    :type="radioFlag ? 'radio' : 'checkbox'"
    :columns="currentOptions"
  />
  <wd-select-picker
    v-model="form.finalConclusion"
    v-model:visible="showFinalConclusionPicker"
    type="radio"
    :columns="hgOptions"
  />
  <wd-select-picker
    v-model="form.md003"
    v-model:visible="showBcpPicker"
    type="radio"
    :columns="bcpOptions"
    @confirm="applyBcpSelection(form.md003)"
  />
  <wd-select-picker
    v-model="currentEquipmentNo"
    v-model:visible="showEquipmentPicker"
    type="radio"
    :columns="equipmentOptions"
  />
  <view v-if="['open', 'close'].includes(currentType)">
    <wd-table :data="itemArray">
      <wd-table-column
        prop="standard"
        label="检查内容及要求"
        align="center"
        :width="320"
      />
      <wd-table-column
        prop="value"
        label="检查结果"
        align="center"
        :width="180"
      >
        <template #value="{ row }">
          <view :class="{ 'page-mes-df__readonly': isAuditMode }" @click="!isAuditMode && selectOptions(row)">
            <text v-if="row.value" :style="{ color: row.value === '符合' ? 'var(--wot-success-main)' : 'var(--wot-danger-main)' }">
              {{ row.value }}
            </text>
            <text v-else :style="{ color: 'var(--wot-text-secondary)' }">
              请选择
            </text>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column
        prop="remark"
        label="情况说明"
        align="center"
      >
        <template #value="{ row }">
          <wd-input v-model="row.remark" :disabled="isAuditMode" />
        </template>
      </wd-table-column>
    </wd-table>
  </view>
  <template v-else-if="['first'].includes(currentType)">
    <wd-table :data="itemArray">
      <wd-table-column
        prop="label"
        label="确认项目"
        align="center"
        :width="150"
      />
      <wd-table-column
        prop="standard"
        label="确认标准"
        align="center"
        :width="320"
      />
      <wd-table-column
        prop="value"
        label="检查结果"
        align="center"
        :width="180"
      >
        <template #value="{ row }">
          <view @click="selectOptions(row)">
            <text v-if="row.value" :style="{ color: row.value === '符合' ? 'var(--wot-success-main)' : 'var(--wot-danger-main)' }">
              {{ row.value }}
            </text>
            <text v-else :style="{ color: 'var(--wot-text-secondary)' }">
              请选择
            </text>
          </view>
        </template>
      </wd-table-column>
    </wd-table>

    <view v-if="Number(currentMaterialLot.gzlCount || 0) > 0" class="jhl-section">
      <view v-if="bcpOptions.length" class="jhl-bcp-row">
        <text class="jhl-bcp-label">
          半成品
        </text>
        <view
          class="jhl-bcp-picker"
          :class="{ 'page-mes-df__readonly': isAuditMode }"
          @click="!isAuditMode && (showBcpPicker = true)"
        >
          <text>{{ getOptionsLabel(bcpOptions, form.md003) || '请选择' }}</text>
        </view>
      </view>
      <view class="jhl-info-row">
        <text class="jhl-info-item">
          比重：{{ form.gravity ?? '-' }}
        </text>
        <text class="jhl-info-item">
          上限：{{ form.upperLimit ?? '-' }}
        </text>
        <text class="jhl-info-item">
          下限：{{ form.lowerLimit ?? '-' }}
        </text>
      </view>
      <view class="jhl-type-row">
        <wd-segmented
          v-model:value="jhlTypeSegment"
          :options="jhlTypeSegmentOptions"
          :disabled="isAuditMode"
        />
      </view>
      <wd-table v-if="Number(form.type) === 0" :data="jhlArray">
        <wd-table-column
          prop="label"
          label="项目"
          align="center"
          :width="100"
        />
        <wd-table-column
          v-for="i in Number(currentMaterialLot.gzlCount || 0)"
          :key="`c_${i}`"
          :prop="`c_${i - 1}`"
          :label="`${i}次`"
          align="center"
          :width="120"
        >
          <template #value="{ row }">
            <wd-input
              v-if="['gw', 'bw'].includes(row.value)"
              v-model="row[`c_${i - 1}`]"
              type="number"
              size="mini"
              :disabled="isAuditMode"
              @input="handleGzlInput(row, i - 1)"
            />
            <text v-else>
              {{ row[`c_${i - 1}`] ?? '-' }}
            </text>
          </template>
        </wd-table-column>
        <wd-table-column
          prop="max"
          label="最大值"
          align="center"
          :width="100"
        />
        <wd-table-column
          prop="min"
          label="最小值"
          align="center"
          :width="100"
        />
        <wd-table-column
          prop="avg"
          label="平均值"
          align="center"
          :width="100"
        />
      </wd-table>

      <view v-if="Number(form.type) === 1" class="jhl-group-wrap">
        <view v-if="!isAuditMode" class="jhl-group-toolbar">
          <wd-button size="small" @click="addJhlGroup">
            新增设备
          </wd-button>
        </view>
        <view
          v-for="(group, gIndex) in jhlGroup"
          :key="gIndex"
          class="jhl-group-block"
        >
          <view class="jhl-group-header">
            <view
              class="jhl-group-equipment"
              :class="{ 'page-mes-df__readonly': isAuditMode }"
              @click="openJhlGroupEquipmentPicker(Number(gIndex))"
            >
              <text>{{ getJhlGroupEquipmentDisplay(group.equipmentNo) }}</text>
            </view>
            <wd-icon
              v-if="!isAuditMode"
              name="minus-circle"
              color="var(--wot-error-main)"
              @click="removeJhlGroup(Number(gIndex))"
            />
          </view>
          <view v-if="!isAuditMode" class="jhl-group-row-add">
            <wd-icon
              name="plus-circle"
              color="var(--wot-success-main)"
              @click="addJhlGroupDataRow(Number(gIndex))"
            />
          </view>
          <wd-table :data="group.jhlArray">
            <wd-table-column
              v-if="!isAuditMode"
              prop="label"
              label=""
              align="center"
              :width="60"
            >
              <template #value="{ index: rIndex }">
                <wd-icon
                  name="minus-circle"
                  color="var(--wot-error-main)"
                  @click="removeJhlGroupDataRow(Number(gIndex), Number(rIndex))"
                />
              </template>
            </wd-table-column>
            <wd-table-column
              prop="label"
              label="头"
              align="center"
              :width="80"
            />
            <wd-table-column
              v-for="i in Number(currentMaterialLot.gzlCount || 0)"
              :key="`${gIndex}_c_${i}`"
              :prop="`c_${i - 1}`"
              :label="`${i}次`"
              align="center"
              :width="120"
            >
              <template #value="{ row }">
                <wd-input
                  v-model="row[`c_${i - 1}`]"
                  type="number"
                  size="mini"
                  :disabled="isAuditMode"
                  @input="handleJhlGroupInput(row, i - 1)"
                />
              </template>
            </wd-table-column>
          </wd-table>
        </view>
      </view>
    </view>

    <view class="first-extra-section">
      <wd-form :model="form" :title-width="180">
        <view class="first-pack-section">
          <wd-form-item title="整箱上限" prop="boxUpperLimit">
            <wd-input v-model="form.boxUpperLimit" type="digit" :disabled="isAuditMode" />
          </wd-form-item>
          <wd-form-item title="整箱中心值" prop="boxCenterValue">
            <wd-input v-model="form.boxCenterValue" type="digit" :disabled="isAuditMode" />
          </wd-form-item>
          <wd-form-item title="整箱下限" prop="boxLowerLimit">
            <wd-input v-model="form.boxLowerLimit" type="digit" :disabled="isAuditMode" />
          </wd-form-item>
          <wd-form-item title="整箱毛重" prop="boxGrossWeight">
            <wd-input v-model="form.boxGrossWeight" type="digit" :disabled="isAuditMode">
              <template #right>
                <text>kg</text>
              </template>
            </wd-input>
          </wd-form-item>
          <wd-form-item title="装箱数量" prop="packQty">
            <wd-input v-model="form.packQty" type="number" :disabled="isAuditMode">
              <template #right>
                <text>pcs</text>
              </template>
            </wd-input>
          </wd-form-item>
        </view>
        <wd-form-item title="容器批号信息" prop="containerBatchImgs">
          <ImageUpload v-model="containerBatchImgsList" />
        </wd-form-item>
        <wd-form-item title="花盒批号信息" prop="boxBatchImgs">
          <ImageUpload v-model="boxBatchImgsList" />
        </wd-form-item>
        <wd-form-item title="最终结论" prop="finalConclusion">
          <view
            :class="{ 'page-mes-df__readonly': isAuditMode }"
            @click="!isAuditMode && (showFinalConclusionPicker = true)"
          >
            <text v-if="form.finalConclusion" :style="{ color: form.finalConclusion === '合格' ? 'var(--wot-success-main)' : 'var(--wot-danger-main)' }">
              {{ form.finalConclusion }}
            </text>
            <text v-else :style="{ color: 'var(--wot-text-secondary)' }">
              请选择
            </text>
          </view>
        </wd-form-item>
        <wd-form-item title="备注" prop="remark">
          <wd-textarea v-model="form.remark" :disabled="isAuditMode" />
        </wd-form-item>
      </wd-form>
    </view>
  </template>

  <view v-if="isAuditMode && form.opTime" class="audit-info">
    <wd-cell title="制单人" :value="form.opUser || '-'" />
    <wd-cell title="制单时间" :value="form.opTime || '-'" />
    <wd-cell title="审核人" :value="form.auditUser || '-'" />
    <wd-cell title="审核时间" :value="form.auditTime || '-'" />
    <wd-cell title="审核结论" :value="form.conclusion || '-'" />
    <wd-cell v-if="form.conclusion === '不符合'" title="拒绝原因" :value="form.rejectReason || '-'" />
  </view>
  <view v-if="isAuditMode && form.opTime" class="audit-reason">
    <wd-input v-model="form.rejectReason" placeholder="拒绝时请填写原因" :disabled="btnLoading" />
  </view>
  <view class="bottom-btn">
    <template v-if="isAuditMode">
      <view v-if="form.opUser" class="flex-wrapper">
        <wd-button :loading="btnLoading" type="success" @click="audit('符合')">
          符合
        </wd-button>
        <wd-button :loading="btnLoading" type="danger" @click="audit('不符合')">
          不符合
        </wd-button>
      </view>
    </template>
    <wd-button v-else :loading="btnLoading" block @click="submit">
      提交
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.flex-wrapper {
  display: flex;
  gap: 16rpx;
  justify-content: space-around;
  align-items: center;
}

.page-mes-df__readonly {
  pointer-events: none;
}

.audit-info {
  margin-bottom: 20rpx;
}

.audit-reason {
  margin-bottom: 20rpx;
}

.bottom-btn {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.jhl-section {
  margin-top: 24rpx;
}

.jhl-bcp-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 12rpx 16rpx;
  margin-bottom: 16rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-info-light, #eef3ff);
  border: 1rpx solid var(--wot-border-info, #d8e3ff);
}

.jhl-bcp-label {
  flex-shrink: 0;
  width: 120rpx;
  color: var(--wot-text-primary, #2f3a52);
  font-size: 24rpx;
  font-weight: 500;
}

.jhl-bcp-picker {
  flex: 1;
  color: var(--wot-text-primary, #2f3a52);
  font-size: 24rpx;
}

.first-extra-section {
  margin-top: 24rpx;
  padding: 16rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-card, #fff);
  border: 1rpx solid var(--wot-border-light, #ebeef5);
}

.first-pack-section {
  margin-bottom: 16rpx;
  padding: 16rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-info-light, #eef3ff);
  border: 1rpx solid var(--wot-border-info, #d8e3ff);
}

.jhl-info-row {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  padding: 12rpx 16rpx;
  margin-bottom: 16rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-info-light, #eef3ff);
  border: 1rpx solid var(--wot-border-info, #d8e3ff);
}

.jhl-info-item {
  color: var(--wot-text-primary, #2f3a52);
  font-size: 24rpx;
  line-height: 1.6;
  font-weight: 500;
}

.jhl-type-row {
  margin-bottom: 16rpx;
}

.jhl-group-wrap {
  margin-top: 16rpx;
}

.jhl-group-toolbar {
  margin-bottom: 16rpx;
}

.jhl-group-block {
  margin-bottom: 24rpx;
  padding: 16rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-card, #fff);
  border: 1rpx solid var(--wot-border-light, #ebeef5);
}

.jhl-group-header {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-bottom: 16rpx;
}

.jhl-group-equipment {
  flex: 1;
  min-height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 20rpx;
  border: 1rpx solid var(--wot-border-light, #dcdfe6);
  border-radius: 12rpx;
  color: var(--wot-text-primary, #303133);
  background: var(--wot-bg-card, #fff);
  font-size: 28rpx;
  font-weight: 500;
}

.jhl-group-row-add {
  margin-bottom: 12rpx;
  padding: 0 8rpx;
}
</style>
