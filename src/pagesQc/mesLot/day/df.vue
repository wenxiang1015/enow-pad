<script setup lang="ts">
/* eslint-disable ts/no-use-before-define */
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { E10ArrivalItem } from '@/types/e10/e10ArrivalItem'
import type { MesLot } from '@/types/production/mesLot'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { ProductionTemplate } from '@/types/production/productionTemplate'
import type { E10Lot } from '@/types/qc/e10Lot'
import type { MesLotDayLineJsonType } from '@/utils/mesLotDayLineJson'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  canAuditMesLotDayLineJson,
  canEditMesLotDayLineJson,
  clearMesLotDayLineJsonRejectInfo,
  getMesLotDayLineJsonField,
  getMesLotDayLineJsonStatus,
  MES_LOT_DAY_LINE_JSON_STATUS,

  parseMesLotDayLineJson,
} from '@/utils/mesLotDayLineJson'
import http from '@/utils/request'

const toast = useGlobalToast()
definePage({
  name: 'mesLotDayLineDf',
  style: {
    navigationBarTitleText: '生产过程控制',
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

const showConclusionPicker = ref(false)
const showFinalConclusionPicker = ref(false)
const showBcpPicker = ref(false)
const showEquipmentPicker = ref(false)
const currentBcpIndex = ref<number | null>(null)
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
  status: MES_LOT_DAY_LINE_JSON_STATUS.DRAFT,
})
const mesLotDayLine = reactive<MesLotDayLine>({})
const itemArray = reactive<DfItemEntity[]>([])
const bcpList = reactive<any[]>([])// 生产批上的半成品数据(包含上下限和比重)
const semiLotList = reactive<E10ArrivalItem[]>([])// 领料半成品物料批
const bcpArray = reactive<any[]>([])// 净含量多组数据（含半成品及上下限比重）
const currentMesLot = reactive<MesLot>({})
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
  { label: '不涉及', value: '不涉及' },
]
const resultColor = (value?: string) => {
  if (value === '符合')
    return 'var(--wot-success-main)'
  if (value === '不涉及')
    return 'var(--wot-text-secondary)'
  return 'var(--wot-danger-main)'
}
const hgOptions: Options[] = [
  { label: '合格', value: '合格' },
  { label: '不合格', value: '不合格' },
]
const currentType = ref<string>('')
const currentOptions = reactive<Options[]>([])
const currentRow = ref<DfItemEntity>(new DfItemEntity())
const currentKey = ref<string>('value')
const auditFlag = ref(false)
const currentJsonText = ref('')
const isAuditMode = computed(() => auditFlag.value && canAuditMesLotDayLineJson(currentJsonText.value))
const isFormReadonly = computed(() => {
  if (isAuditMode.value)
    return true
  return !canEditMesLotDayLineJson(currentJsonText.value)
})
const canSaveDraft = computed(() => canEditMesLotDayLineJson(currentJsonText.value))
const canSubmitForm = computed(() => canEditMesLotDayLineJson(currentJsonText.value))
const statusLabelMap: Record<string, string> = {
  [MES_LOT_DAY_LINE_JSON_STATUS.DRAFT]: '待提交',
  [MES_LOT_DAY_LINE_JSON_STATUS.PENDING]: '待审核',
  [MES_LOT_DAY_LINE_JSON_STATUS.PASS]: '已通过',
  [MES_LOT_DAY_LINE_JSON_STATUS.REJECT]: '已驳回',
}
const currentStatusLabel = computed(() => statusLabelMap[getMesLotDayLineJsonStatus(currentJsonText.value)] || statusLabelMap[form.status] || '待提交')
const rejectDetail = computed(() => {
  if (isAuditMode.value)
    return null
  const json = parseMesLotDayLineJson(currentJsonText.value)
  if (!json || getMesLotDayLineJsonStatus(currentJsonText.value) !== MES_LOT_DAY_LINE_JSON_STATUS.REJECT)
    return null
  return {
    auditUser: String(json.auditUser || form.auditUser || ''),
    auditTime: String(json.auditTime || form.auditTime || ''),
    rejectReason: String(json.rejectReason || form.rejectReason || ''),
  }
})

const semiLotOptions = computed(() => {
  return semiLotList.map(item => ({
    label: String(item.lotCode ?? ''),
    value: String(item.lotCode ?? ''),
  }))
})

/** 首件且存在半成品净含量时，需填写半成品物料批 */
const isBcpLotRequired = computed(() => {
  return currentType.value === 'first'
    && Number(currentMaterialLot.gzlCount || 0) > 0
    && semiLotOptions.value.length > 0
    && bcpArray.length > 0
})

const isBcpLotFilled = computed(() => {
  if (!isBcpLotRequired.value)
    return true
  return bcpArray.every(item => String(item?.lotCode ?? '').trim())
})

const canAuditPass = computed(() => isBcpLotFilled.value)

const currentBcpLotCode = computed({
  get: () => {
    if (currentBcpIndex.value === null)
      return ''
    return bcpArray[currentBcpIndex.value]?.lotCode ?? ''
  },
  set: (val: string | number) => {
    if (currentBcpIndex.value === null)
      return
    const bcpItem = bcpArray[currentBcpIndex.value]
    if (bcpItem)
      applySemiLotSelection(bcpItem, val)
  },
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

const applyBcpConfig = (bcpItem: any, md003: string | number) => {
  const item = bcpList.find(row => String(row.md003) === String(md003))
  if (!item) {
    bcpItem.md003 = md003
    bcpItem.md001 = ''
    bcpItem.unit = ''
    bcpItem.upperLimit = ''
    bcpItem.lowerLimit = ''
    bcpItem.gravity = ''
    return
  }
  bcpItem.md003 = md003
  bcpItem.md001 = item.md001
  bcpItem.unit = item.unit
  bcpItem.upperLimit = item.upperLimit
  bcpItem.lowerLimit = item.lowerLimit
  bcpItem.gravity = item.gravity
  recomputeBcpItemGzl(bcpItem)
}

const applySemiLotSelection = (bcpItem: any, lotCode: string | number | undefined) => {
  if (!lotCode) {
    bcpItem.lotCode = ''
    bcpItem.itemCode = ''
    bcpItem.md003 = ''
    bcpItem.md001 = ''
    bcpItem.unit = ''
    bcpItem.upperLimit = ''
    bcpItem.lowerLimit = ''
    bcpItem.gravity = ''
    recomputeBcpItemGzl(bcpItem)
    return
  }
  const arrivalItem = semiLotList.find(row => String(row.lotCode) === String(lotCode))
  bcpItem.lotCode = lotCode
  bcpItem.itemCode = arrivalItem?.itemCode ?? bcpItem.itemCode ?? ''
  if (arrivalItem?.itemCode)
    applyBcpConfig(bcpItem, arrivalItem.itemCode)
}

const tryAutoSelectSemiLot = (bcpItem: any) => {
  if (semiLotList.length !== 1 || bcpItem.lotCode)
    return
  const lotCode = semiLotList[0]?.lotCode
  if (!lotCode)
    return
  applySemiLotSelection(bcpItem, lotCode)
}

const tryMatchSemiLotByMd003 = (bcpItem: any) => {
  if (bcpItem.lotCode || !bcpItem.md003)
    return
  const matches = semiLotList.filter(row => String(row.itemCode) === String(bcpItem.md003))
  if (matches.length === 1 && matches[0].lotCode)
    applySemiLotSelection(bcpItem, matches[0].lotCode)
}

const openSemiLotPicker = (bcpIndex: number) => {
  if (isFormReadonly.value)
    return
  currentBcpIndex.value = bcpIndex
  showBcpPicker.value = true
}

const clearSemiLot = (bcpIndex: number) => {
  if (isFormReadonly.value)
    return
  const bcpItem = bcpArray[bcpIndex]
  if (!bcpItem)
    return
  applySemiLotSelection(bcpItem, '')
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

const resetFirstFormExtra = () => {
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

const addJhlGroup = (bcpIndex: number) => {
  const bcpItem = bcpArray[bcpIndex]
  if (!bcpItem)
    return
  if (!bcpItem.jhlGroup)
    bcpItem.jhlGroup = []
  bcpItem.jhlGroup.push(createJhlGroupItem())
}

const jhlTypeSegment = computed({
  get: () => (Number(form.type) === 1 ? '客标' : '通标'),
  set: (val: string) => {
    form.type = val === '客标' ? 1 : 0
    if (form.type === 1) {
      bcpArray.forEach((bcpItem, bIndex) => {
        if (!bcpItem.jhlGroup?.length)
          addJhlGroup(bIndex)
      })
    }
  },
})

const removeJhlGroup = (bcpIndex: number, groupIndex: number) => {
  const bcpItem = bcpArray[bcpIndex]
  if (!bcpItem?.jhlGroup)
    return
  bcpItem.jhlGroup.splice(groupIndex, 1)
}

const addJhlGroupDataRow = (bcpIndex: number, groupIndex: number) => {
  const group = bcpArray[bcpIndex]?.jhlGroup?.[groupIndex]
  if (!group)
    return
  group.jhlArray.push(createJhlGroupDataRow(group.jhlArray.length + 1))
}

const removeJhlGroupDataRow = (bcpIndex: number, groupIndex: number, rowIndex: number) => {
  const group = bcpArray[bcpIndex]?.jhlGroup?.[groupIndex]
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

const buildJhlGroupFromSource = (array: any[]) => {
  const count = Number(currentMaterialLot.gzlCount || 0)
  const groups: any[] = []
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
    groups.push(group)
  }
  return groups
}

const openJhlGroupEquipmentPicker = (bcpIndex: number, groupIndex: number) => {
  if (isAuditMode.value)
    return
  const group = bcpArray[bcpIndex]?.jhlGroup?.[groupIndex]
  if (!group)
    return
  currentEquipmentGroup.value = group
  showEquipmentPicker.value = true
}

const loadEquipmentList = async () => {
  const list: any[] = await http.get('/production/equipment/all')
  equipmentList.length = 0
  if (list?.length)
    equipmentList.push(...list)
}

const computeGzlColumn = (bcpItem: any, colIndex: number) => {
  const jhlArray = bcpItem.jhlArray || []
  const bwRow = jhlArray.find((i: any) => i.value === 'bw')
  const gwRow = jhlArray.find((i: any) => i.value === 'gw')
  const nwRow = jhlArray.find((i: any) => i.value === 'nw')
  const vRow = jhlArray.find((i: any) => i.value === 'v')
  const key = `c_${colIndex}`

  const bw = Number(bwRow?.[key])
  const nw = Number(nwRow?.[key])

  // 与 enow-app 一致：填瓶重+净重，反算毛重
  let computedNw: number | undefined
  if (!Number.isNaN(bw) && !Number.isNaN(nw)) {
    if (gwRow)
      gwRow[key] = Number((nw + bw).toFixed(2))
    computedNw = nw
  }
  else {
    if (gwRow)
      gwRow[key] = undefined
    if (!Number.isNaN(nw))
      computedNw = nw
  }

  const gravity = Number(bcpItem.gravity)
  if (vRow) {
    if (computedNw !== undefined && !Number.isNaN(gravity) && gravity !== 0)
      vRow[key] = Number((computedNw / gravity).toFixed(2))
    else
      vRow[key] = undefined
  }

  for (const row of jhlArray)
    computeGzlRow(row)
}

const handleGzlInput = (bcpItem: any, row: any, colIndex: number) => {
  const key = `c_${colIndex}`
  const num = Number(row[key])
  if (Number.isNaN(num)) {
    row[key] = undefined
  }
  else {
    row[key] = Number(num.toFixed(2))
  }
  computeGzlColumn(bcpItem, colIndex)
}

const recomputeBcpItemGzl = (bcpItem: any) => {
  const count = Number(currentMaterialLot.gzlCount || 0)
  for (let i = 0; i < count; i++)
    computeGzlColumn(bcpItem, i)
}

const createBcpItem = () => ({
  lotCode: '',
  itemCode: '',
  md003: '',
  md001: '',
  unit: '',
  gravity: '',
  upperLimit: '',
  lowerLimit: '',
  jhlArray: buildJhlArray(),
  jhlGroup: [] as any[],
})

/** 回写 mes_lot_day_line.bcp_array 时只保留基础字段 */
const BCP_BASIC_KEYS = ['lotCode', 'itemCode', 'md003', 'md001', 'unit', 'gravity', 'upperLimit', 'lowerLimit'] as const

const pickBcpBasicFields = (item: any) => {
  const result: Record<string, any> = {}
  for (const key of BCP_BASIC_KEYS)
    result[key] = item[key] ?? ''
  if (!result.itemCode && result.md003)
    result.itemCode = result.md003
  return result
}

const addBcpGroup = () => {
  const item = createBcpItem()
  tryAutoSelectSemiLot(item)
  bcpArray.push(item)
  if (form.type === 1 && !item.jhlGroup.length)
    addJhlGroup(bcpArray.length - 1)
}

const removeBcpGroup = (index: number) => {
  bcpArray.splice(index, 1)
}

const migrateLegacyJhlData = (json: any) => {
  const item: any = {
    lotCode: '',
    itemCode: '',
    md003: json.md003 ?? '',
    md001: json.md001 ?? '',
    unit: json.unit ?? '',
    gravity: json.gravity ?? '',
    upperLimit: json.upperLimit ?? '',
    lowerLimit: json.lowerLimit ?? '',
    jhlArray: [],
    jhlGroup: [],
  }
  if (json.jhlArray?.length) {
    item.jhlArray = json.jhlArray.map((row: any) => ({ ...row }))
  }
  else {
    item.jhlArray = buildJhlArray()
  }
  if (json.jhlGroup?.length)
    item.jhlGroup = buildJhlGroupFromSource(json.jhlGroup)
  return item
}

const restoreBcpArray = (array: any[]) => {
  bcpArray.length = 0
  for (const source of array) {
    const item: any = {
      lotCode: source.lotCode ?? '',
      itemCode: source.itemCode ?? '',
      md003: source.md003 ?? '',
      md001: source.md001 ?? '',
      unit: source.unit ?? '',
      gravity: source.gravity ?? '',
      upperLimit: source.upperLimit ?? '',
      lowerLimit: source.lowerLimit ?? '',
      jhlArray: [],
      jhlGroup: [],
    }
    if (source.jhlArray?.length) {
      item.jhlArray = source.jhlArray.map((row: any) => ({ ...row }))
    }
    else {
      item.jhlArray = buildJhlArray()
    }
    if (source.jhlGroup?.length)
      item.jhlGroup = buildJhlGroupFromSource(source.jhlGroup)
    if (item.lotCode && semiLotList.some(row => String(row.lotCode) === String(item.lotCode)))
      applySemiLotSelection(item, item.lotCode)
    else
      tryMatchSemiLotByMd003(item)
    if (item.gravity)
      recomputeBcpItemGzl(item)
    bcpArray.push(item)
  }
}

const loadRecentBcpLotCodes = async (itemCode: string) => {
  const res: any = await http.get('/production/mesLotDayLine/recentBcpLotCodes', { itemCode }, { skipLoading: true })
  const list = Array.isArray(res) ? res : res?.data
  return Array.isArray(list) ? list.map(code => String(code ?? '').trim()).filter(Boolean) : []
}

const loadSemiLotList = async () => {
  semiLotList.length = 0
  const moNo = currentMesLot.scheduleCode
  if (moNo) {
    const res: any = await http.get('/e10/allIssueReceiptD', { moNo }, { skipLoading: true })
    const list: E10ArrivalItem[] = Array.isArray(res) ? res : res?.data || []
    semiLotList.push(...list.filter(item =>
      String(item.mb005) === '103'
      && String(item.docNo ?? '').startsWith('56'),
    ))
  }

  const itemCodes = new Set<string>()
  for (const item of semiLotList) {
    const itemCode = String(item.itemCode ?? '').trim()
    if (itemCode)
      itemCodes.add(itemCode)
  }
  for (const item of bcpList) {
    const itemCode = String(item.md003 ?? '').trim()
    if (itemCode)
      itemCodes.add(itemCode)
  }

  const existLotCodes = new Set(semiLotList.map(item => String(item.lotCode ?? '').trim()).filter(Boolean))
  for (const itemCode of itemCodes) {
    const lotCodes = await loadRecentBcpLotCodes(itemCode)
    for (const lotCode of lotCodes) {
      if (existLotCodes.has(lotCode))
        continue
      existLotCodes.add(lotCode)
      semiLotList.push({ lotCode, itemCode })
    }
  }
}

const buildJhlArray = () => {
  const gzlTypeArray = [
    { label: '毛重', value: 'gw' },
    { label: '瓶重', value: 'bw' },
    { label: '净重', value: 'nw' },
    { label: '体积', value: 'v' },
  ]
  const result: any[] = []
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
    result.push(o)
  }
  return result
}

const initMesLot = async () => {
  if (!mesLotDayLine.lotNo)
    return

  const mesLotRes: ApiResult<MesLot> = await http.get(`/production/mesLotActual/getByLotNo/${mesLotDayLine.lotNo}`)
  if (mesLotRes.code === 200 && mesLotRes.data) {
    Object.assign(currentMesLot, mesLotRes.data)
    bcpList.length = 0
    if (mesLotRes.data.bcpArray)
      bcpList.push(...JSON.parse(mesLotRes.data.bcpArray))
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
    bcpArray.length = 0
    bcpList.length = 0
    semiLotList.length = 0
    Object.keys(currentMaterialLot).forEach(key => delete (currentMaterialLot as any)[key])
    Object.keys(currentMesLot).forEach(key => delete (currentMesLot as any)[key])
  }
  let savedBcpArray: any[] | null = null
  let legacyJhlData: any | null = null
  const res: ApiResult<MesLotDayLine> = await http.get(`/production/mesLotDayLine/${obj.id}`)
  if (res.code === 200 && res.data) {
    const data: MesLotDayLine = res.data
    Object.assign(mesLotDayLine, data)
    const jsonKey = getMesLotDayLineJsonKey(currentType.value)
    const currentJson = (data as Record<string, any>)[jsonKey]
    if (currentJson) {
      const json = JSON.parse(currentJson)
      currentJsonText.value = currentJson
      form.status = getMesLotDayLineJsonStatus(currentJson)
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
        if (json.bcpArray?.length) {
          savedBcpArray = json.bcpArray
        }
        else if (json.jhlArray?.length || json.jhlGroup?.length || json.md003) {
          legacyJhlData = json
        }
      }
    }
    else {
      currentJsonText.value = ''
      form.status = MES_LOT_DAY_LINE_JSON_STATUS.DRAFT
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
      await loadSemiLotList()
      await loadEquipmentList()

      if (savedBcpArray?.length) {
        restoreBcpArray(savedBcpArray)
      }
      else if (legacyJhlData) {
        const item = migrateLegacyJhlData(legacyJhlData)
        tryMatchSemiLotByMd003(item)
        bcpArray.push(item)
      }
      else {
        addBcpGroup()
      }

      if (Number(form.type) === 1) {
        bcpArray.forEach((bcpItem, bIndex) => {
          if (!bcpItem.jhlGroup?.length)
            addJhlGroup(bIndex)
        })
      }
    }
  }
  loading.close()
}
const buildJsonPayload = () => {
  let jsonForm: any = Object.assign({}, form)
  jsonForm.array = itemArray
  if (currentType.value === 'first') {
    jsonForm.bcpArray = bcpArray
    ;['md003', 'md001', 'unit', 'upperLimit', 'lowerLimit', 'gravity', 'jhlArray', 'jhlGroup']
      .forEach(key => delete jsonForm[key])
  }
  if (!isAuditMode.value)
    jsonForm = clearMesLotDayLineJsonRejectInfo(jsonForm)
  return jsonForm
}
const resetLocalRejectInfo = (status: string) => {
  form.auditUser = ''
  form.auditTime = ''
  form.rejectReason = ''
  form.conclusion = ''
  form.opUser = ''
  form.opTime = ''
  form.submitUser = ''
  form.submitTime = ''
  form.status = status
}
const buildTypeRequestPayload = (jsonForm: any) => {
  const jsonKey = getMesLotDayLineJsonField(currentType.value as MesLotDayLineJsonType)
  const payload: any = {
    id: mesLotDayLine.id,
    auditType: currentType.value,
    [jsonKey]: JSON.stringify(jsonForm),
  }
  // 后端 saveTypeJson/submitType 只认请求体顶层 bcpArray，写入列 bcp_array
  if (currentType.value === 'first')
    payload.bcpArray = JSON.stringify(bcpArray.map(pickBcpBasicFields))
  return payload
}

/** 确认项：指定字段含关键字且检查结果为「符合」 */
const isItemMatched = (row: DfItemEntity, keyword: string, field: 'standard' | 'label') => {
  const text = String(row?.[field] ?? '')
  return text.includes(keyword) && String(row?.value ?? '') === '符合'
}

/** 半成品物料批选项非空，且每组都已选择 */
const isAllSemiLotsSelected = () => {
  if (!semiLotOptions.value.length || !bcpArray.length)
    return false
  return bcpArray.every(item => String(item?.lotCode ?? '').trim() !== '')
}

const updateVerificationFlags = async (payload: Record<string, any>) => {
  const processId = mesLotDayLine.processId
  if (!processId)
    return
  const res: ApiResult<any> = await http.put('/production/verification/update', {
    id: Number(processId),
    ...payload,
  })
  if (res.code !== 200)
    throw new Error(res.msg || '同步确认项失败')
}

/** 开线保存：检查内容含「环境」且符合 → environment=1 */
const syncVerificationFlagsOnOpenSave = async () => {
  if (!itemArray.some(row => isItemMatched(row, '环境', 'standard')))
    return
  await updateVerificationFlags({ environment: 1 })
}

/** 首件提交：根据填写结果回写生产过程确认表对应字段 */
const syncVerificationFlagsOnFirstSubmit = async () => {
  const payload: Record<string, any> = {}
  let hasUpdate = false

  if (itemArray.some(row => isItemMatched(row, '标样', 'standard'))) {
    payload.referenceMaterial = 1
    hasUpdate = true
  }
  if (itemArray.some(row => isItemMatched(row, '净含量', 'label'))) {
    payload.netContentSc = 1
    hasUpdate = true
  }
  if (itemArray.some(row => isItemMatched(row, '外箱与箱贴', 'label'))) {
    payload.outerBox = 1
    hasUpdate = true
  }
  if (isAllSemiLotsSelected()) {
    payload.batchNo = 1
    payload.codingRules = 1
    hasUpdate = true
  }

  if (!hasUpdate)
    return

  await updateVerificationFlags(payload)
}

const saveDraft = async () => {
  if (isAuditMode.value || !canSaveDraft.value)
    return
  try {
    btnLoading.value = true
    const payload = buildJsonPayload()
    const res: ApiResult<any> = await http.put('/production/mesLotDayLine', buildTypeRequestPayload(payload))
    if (res.code === 200) {
      if (currentType.value === 'open') {
        try {
          await syncVerificationFlagsOnOpenSave()
        }
        catch (err: any) {
          console.error('[开线] 同步确认项失败', err)
          toast.error(err?.message || '保存成功，但同步确认项失败')
          return
        }
      }
      resetLocalRejectInfo(MES_LOT_DAY_LINE_JSON_STATUS.DRAFT)
      currentJsonText.value = JSON.stringify(payload)
      toast.success({
        msg: '保存成功',
        closed: leaveAfterSuccess,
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
const submitForm = async () => {
  if (isAuditMode.value || !canSubmitForm.value)
    return
  try {
    btnLoading.value = true
    const payload = buildJsonPayload()
    const res: ApiResult<any> = await http.put('/production/mesLotDayLine/submitType', buildTypeRequestPayload(payload))
    if (res.code === 200) {
      if (currentType.value === 'first') {
        try {
          await syncVerificationFlagsOnFirstSubmit()
        }
        catch (err: any) {
          console.error('[首件] 同步确认项失败', err)
          toast.error(err?.message || '提交成功，但同步确认项失败')
          return
        }
      }
      resetLocalRejectInfo(MES_LOT_DAY_LINE_JSON_STATUS.PENDING)
      currentJsonText.value = JSON.stringify(payload)
      toast.success({
        msg: '提交成功',
        closed: leaveAfterSuccess,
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
  if (conclusion === '符合' && !canAuditPass.value) {
    toast.warning({ msg: '半成品物料批未填写，不可审核为符合' })
    return
  }
  if (conclusion === '不符合' && !form.rejectReason?.trim()) {
    toast.warning({ msg: '请填写拒绝原因' })
    return
  }
  const jsonForm: any = buildJsonPayload()
  jsonForm.conclusion = conclusion
  if (conclusion === '不符合')
    jsonForm.rejectReason = form.rejectReason

  try {
    btnLoading.value = true
    const res: ApiResult<any> = await http.put('/production/mesLotDayLine/auditType', buildTypeRequestPayload(jsonForm))

    if (res.code === 200) {
      toast.success({
        msg: '审核成功',
        closed: leaveAfterSuccess,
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

const leaveAfterSuccess = () => {
  uni.$emit('refreshMesLotDay')
  uni.$emit('refreshProcessVerification')
  uni.navigateBack({
    fail: () => {
      uni.reLaunch({ url: '/pagesQc/index' })
    },
  })
}

onLoad((query?: Record<string, string | undefined>) => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)
  // 企微驳回消息深链：pagesQc/mesLot/day/df?id=xx&type=open|first|close
  if (query?.id && query?.type) {
    init({
      id: Number(query.id),
      type: String(query.type),
      auditFlag: false,
    })
  }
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
    v-model="currentBcpLotCode"
    v-model:visible="showBcpPicker"
    type="radio"
    :columns="semiLotOptions"
  />
  <wd-select-picker
    v-model="currentEquipmentNo"
    v-model:visible="showEquipmentPicker"
    type="radio"
    :columns="equipmentOptions"
  />
  <view v-if="['open', 'close'].includes(currentType)">
    <view v-if="currentType === 'open'" class="sync-tip">
      <text class="sync-tip-title">
        保存时将自动同步确认项：
      </text>
      <text class="sync-tip-item">
        检查内容及要求含「环境」且检查结果为「符合」→ 现场环境确认
      </text>
    </view>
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
          <view :class="{ 'page-mes-df__readonly': isFormReadonly }" @click="!isFormReadonly && selectOptions(row)">
            <text v-if="row.value" :style="{ color: resultColor(row.value) }">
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
          <wd-input v-model="row.remark" :disabled="isFormReadonly" />
        </template>
      </wd-table-column>
    </wd-table>
  </view>
  <template v-else-if="['first'].includes(currentType)">
    <view class="sync-tip">
      <text class="sync-tip-title">
        提交时将自动同步确认项：
      </text>
      <text class="sync-tip-item">
        1. 确认标准含「标样」且检查结果为「符合」→ 标样确认
      </text>
      <text class="sync-tip-item">
        2. 确认项目含「净含量」且检查结果为「符合」→ 净含量确认
      </text>
      <text class="sync-tip-item">
        3. 确认项目含「外箱与箱贴」且检查结果为「符合」→ 外箱标贴确认
      </text>
      <text class="sync-tip-item">
        4. 有半成品物料批可选，且每组都已选择 → 料体批号、编码规则确认
      </text>
    </view>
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
            <text v-if="row.value" :style="{ color: resultColor(row.value) }">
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
      <view class="jhl-type-row">
        <wd-segmented
          v-model:value="jhlTypeSegment"
          :options="jhlTypeSegmentOptions"
          :disabled="isFormReadonly"
        />
      </view>
      <view v-if="!isFormReadonly" class="bcp-group-toolbar">
        <wd-button size="small" @click="addBcpGroup">
          新增半成品
        </wd-button>
      </view>
      <view
        v-for="(bcpItem, bIndex) in bcpArray"
        :key="bIndex"
        class="bcp-group-block"
      >
        <view class="bcp-group-header">
          <view v-if="semiLotOptions.length" class="jhl-bcp-row">
            <text class="jhl-bcp-label">
              半成品物料批
            </text>
            <view
              class="jhl-bcp-picker"
              :class="{ 'page-mes-df__readonly': isFormReadonly }"
              @click="openSemiLotPicker(Number(bIndex))"
            >
              <text class="jhl-bcp-picker-text">
                {{ getOptionsLabel(semiLotOptions, bcpItem.lotCode) || bcpItem.lotCode || '请选择' }}
              </text>
              <wd-icon
                v-if="!isFormReadonly && bcpItem.lotCode"
                name="close-circle"
                color="var(--wot-color-gray-5, #c0c4cc)"
                @click.stop="clearSemiLot(Number(bIndex))"
              />
            </view>
          </view>
          <wd-icon
            v-if="!isFormReadonly && bcpArray.length > 1"
            name="minus-circle"
            color="var(--wot-danger-main)"
            @click="removeBcpGroup(Number(bIndex))"
          />
        </view>
        <view class="jhl-info-row">
          <text class="jhl-info-item">
            半成品：{{ bcpItem.md003 ? (bcpItem.md001 ? `${bcpItem.md003} (${bcpItem.md001})` : bcpItem.md003) : '-' }}
          </text>
          <text class="jhl-info-item">
            比重：{{ bcpItem.gravity ?? '-' }}
          </text>
          <text class="jhl-info-item">
            上限：{{ bcpItem.upperLimit ?? '-' }}
          </text>
          <text class="jhl-info-item">
            下限：{{ bcpItem.lowerLimit ?? '-' }}
          </text>
        </view>
        <wd-table v-if="Number(form.type) === 0" :data="bcpItem.jhlArray">
          <wd-table-column
            prop="label"
            label="项目"
            align="center"
            :width="100"
          />
          <wd-table-column
            v-for="i in Number(currentMaterialLot.gzlCount || 0)"
            :key="`b_${bIndex}_c_${i}`"
            :prop="`c_${i - 1}`"
            :label="`${i}次`"
            align="center"
            :width="120"
          >
            <template #value="{ row }">
              <wd-input
                v-if="['bw', 'nw'].includes(row.value)"
                v-model="row[`c_${i - 1}`]"
                type="number"
                size="mini"
                :disabled="isFormReadonly"
                @input="handleGzlInput(bcpItem, row, i - 1)"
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
          <view v-if="!isFormReadonly" class="jhl-group-toolbar">
            <wd-button size="small" @click="addJhlGroup(Number(bIndex))">
              新增设备
            </wd-button>
          </view>
          <view
            v-for="(group, gIndex) in bcpItem.jhlGroup"
            :key="`${bIndex}_${gIndex}`"
            class="jhl-group-block"
          >
            <view class="jhl-group-header">
              <view
                class="jhl-group-equipment"
                :class="{ 'page-mes-df__readonly': isFormReadonly }"
                @click="openJhlGroupEquipmentPicker(Number(bIndex), Number(gIndex))"
              >
                <text>{{ getJhlGroupEquipmentDisplay(group.equipmentNo) }}</text>
              </view>
              <wd-icon
                v-if="!isFormReadonly"
                name="minus-circle"
                color="var(--wot-danger-main)"
                @click="removeJhlGroup(Number(bIndex), Number(gIndex))"
              />
            </view>
            <view v-if="!isFormReadonly" class="jhl-group-row-add">
              <wd-icon
                name="plus-circle"
                color="var(--wot-success-main)"
                @click="addJhlGroupDataRow(Number(bIndex), Number(gIndex))"
              />
            </view>
            <wd-table :data="group.jhlArray">
              <wd-table-column
                v-if="!isFormReadonly"
                prop="label"
                label=""
                align="center"
                :width="60"
              >
                <template #value="{ index: rIndex }">
                  <wd-icon
                    name="minus-circle"
                    color="var(--wot-danger-main)"
                    @click="removeJhlGroupDataRow(Number(bIndex), Number(gIndex), Number(rIndex))"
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
                :key="`b_${bIndex}_g_${gIndex}_c_${i}`"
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
                    :disabled="isFormReadonly"
                    @input="handleJhlGroupInput(row, i - 1)"
                  />
                </template>
              </wd-table-column>
            </wd-table>
          </view>
        </view>
      </view>
    </view>

    <view class="first-extra-section">
      <wd-form :model="form" :title-width="180">
        <view class="first-pack-section">
          <wd-form-item title="整箱上限" prop="boxUpperLimit">
            <wd-input v-model="form.boxUpperLimit" type="digit" :disabled="isFormReadonly" />
          </wd-form-item>
          <wd-form-item title="整箱中心值" prop="boxCenterValue">
            <wd-input v-model="form.boxCenterValue" type="digit" :disabled="isFormReadonly" />
          </wd-form-item>
          <wd-form-item title="整箱下限" prop="boxLowerLimit">
            <wd-input v-model="form.boxLowerLimit" type="digit" :disabled="isFormReadonly" />
          </wd-form-item>
          <wd-form-item title="整箱毛重" prop="boxGrossWeight">
            <wd-input v-model="form.boxGrossWeight" type="digit" :disabled="isFormReadonly">
              <template #right>
                <text>kg</text>
              </template>
            </wd-input>
          </wd-form-item>
          <wd-form-item title="装箱数量" prop="packQty">
            <wd-input v-model="form.packQty" type="number" :disabled="isFormReadonly">
              <template #right>
                <text>pcs</text>
              </template>
            </wd-input>
          </wd-form-item>
        </view>
        <wd-form-item title="容器批号信息" prop="containerBatchImgs">
          <ImageUpload v-model="form.containerBatchImgs" />
        </wd-form-item>
        <wd-form-item title="花盒批号信息" prop="boxBatchImgs">
          <ImageUpload v-model="form.boxBatchImgs" />
        </wd-form-item>
        <wd-form-item title="最终结论" prop="finalConclusion">
          <view
            :class="{ 'page-mes-df__readonly': isFormReadonly }"
            @click="!isFormReadonly && (showFinalConclusionPicker = true)"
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
          <wd-textarea v-model="form.remark" :disabled="isFormReadonly" />
        </wd-form-item>
      </wd-form>
    </view>
  </template>
  <view v-if="!isAuditMode" class="audit-status-bar">
    <wd-cell title="审核状态" :value="currentStatusLabel" />
  </view>
  <view
    v-if="rejectDetail"
    class="audit-info reject-info"
  >
    <wd-cell title="审核人" :value="rejectDetail.auditUser || '-'" />
    <wd-cell title="审核时间" :value="rejectDetail.auditTime || '-'" />
    <wd-cell title="驳回原因" :value="rejectDetail.rejectReason || '-'" />
  </view>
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
      <view v-if="form.opTime" class="flex-wrapper">
        <wd-button :loading="btnLoading" type="success" :disabled="!canAuditPass" @click="audit('符合')">
          符合
        </wd-button>
        <wd-button :loading="btnLoading" type="danger" @click="audit('不符合')">
          不符合
        </wd-button>
      </view>
    </template>
    <template v-else>
      <view v-if="canSaveDraft" class="flex-wrapper">
        <wd-button :loading="btnLoading" plain block @click="saveDraft">
          保存
        </wd-button>
        <wd-button :loading="btnLoading" block @click="submitForm">
          提交
        </wd-button>
      </view>
    </template>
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

.reject-info {
  margin-bottom: 20rpx;
  border: 1rpx solid var(--wot-danger-light, #ffd8d8);
  border-radius: 12rpx;
  background: var(--wot-danger-light-bg, #fff5f5);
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

.sync-tip {
  margin-bottom: 20rpx;
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: #fff9e6;
  border: 1rpx solid #f3e3b2;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.sync-tip-title {
  font-size: 26rpx;
  font-weight: 600;
  color: #8a6d3b;
  line-height: 1.5;
}

.sync-tip-item {
  font-size: 24rpx;
  color: #8a6d3b;
  line-height: 1.5;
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
  width: 180rpx;
  color: var(--wot-text-primary, #2f3a52);
  font-size: 24rpx;
  font-weight: 500;
  white-space: nowrap;
}

.jhl-bcp-picker {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 12rpx;
  min-width: 0;
  color: var(--wot-text-primary, #2f3a52);
  font-size: 24rpx;
}

.jhl-bcp-picker-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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

.bcp-group-toolbar {
  margin-bottom: 16rpx;
}

.bcp-group-block {
  margin-bottom: 24rpx;
  padding: 16rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-info-light, #f8faff);
  border: 1rpx solid var(--wot-border-info, #d8e3ff);
}

.bcp-group-header {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-bottom: 16rpx;
}

.bcp-group-header .jhl-bcp-row {
  flex: 1;
  margin-bottom: 0;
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
