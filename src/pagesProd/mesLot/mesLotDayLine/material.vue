<script setup lang="ts">
import type { SpanMethodParams } from '@wot-ui/ui/components/wd-table/types'
import type { ApiResult } from '@/types/common/apiResult'
import type { E10ArrivalItem } from '@/types/e10/e10ArrivalItem'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { MesMaterial, MesMaterialDisplayRow } from '@/types/production/mesMaterial'
import type { MesMaterialDown } from '@/types/production/mesMaterialDown'
import type { MesMaterialUp } from '@/types/production/mesMaterialUp'
import type { SysTreeData } from '@/types/system/treeData'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { resolveDayLineId } from '@/utils/mesLotDayLineContext'
import { resolvePageQueryParam } from '@/utils/pageContext'
import http from '@/utils/request'
import { scanCode } from '@/utils/scanCode'
import {
  flattenTreeSelectOptions,
  isTransferLabel,
  isTransferReason,
  toTree,
} from '@/utils/tree'

definePage({
  name: 'mesLotDayLineMaterial',
  style: {
    navigationBarTitleText: '上料',
  },
})

/** E10 领料单号以 56 开头，退料为 57 */
const ISSUE_DOC_PREFIX = '56'
/** 生产-不良类型 */
const DOWN_REASON_TREE_TYPE = 27

const toast = useGlobalToast()
const issueLoading = ref(false)
const submitLoading = ref(false)
const lotDayId = ref<number>()
const processContext = reactive<MesLotDayLine>({})
const materialList = reactive<MesMaterial[]>([])
const upList = reactive<MesMaterialUp[]>([])
const downList = reactive<MesMaterialDown[]>([])
const displayList = reactive<MesMaterialDisplayRow[]>([])
/** 领料单明细缓存（用于汇总与点击查看来源） */
const issueLines = reactive<E10ArrivalItem[]>([])

const showIssueDetail = ref(false)
const detailLoading = ref(false)
const detailTitle = ref('')
const detailRows = reactive<E10ArrivalItem[]>([])

const downReasonFlat = reactive<SysTreeData[]>([])
const downReasonOptions = ref<{ value: string, label: string }[]>([])

const showUpPopup = ref(false)
const showDownPopup = ref(false)
const showBatchUpPopup = ref(false)
const showDownTypePicker = ref(false)
const activeMaterial = ref<MesMaterial | null>(null)
const upForm = reactive({ nums: '' })
/** 扫码带入的序号，仅展示，不参与提交 */
const scanSeq = ref('')
const downForm = reactive({
  nums: '',
  typeId: '' as string,
  scheduleCode: '',
})
/** 批量上料编辑行 */
interface BatchUpRow {
  materialId: number
  itemCode: string
  itemName: string
  lotCode: string
  e10Nums: string
  sapNums: string
  remainNums: string
  nums: string
}
const batchUpRows = reactive<BatchUpRow[]>([])
const batchUpLoading = ref(false)

/** 可上料余量 = e10发料量 - sap库存量 */
const calcRemainUp = (e10?: number | string, sap?: number | string) => {
  const remain = toPositiveNumber(e10) - toPositiveNumber(sap)
  return remain > 0 ? remain : 0
}

const reloadMaterialsAndOps = async () => {
  await loadMaterials()
  await loadOps()
}

const contextDisplay = computed(() => ({
  lineNo: processContext.lineNo || '-',
  lotNo: processContext.lotNo || '-',
  lotCode: processContext.lotCode || '-',
  itemCode: processContext.itemCode || processContext.productNo || '-',
  itemName: processContext.itemName || processContext.productName || '-',
}))

const downTypeLabel = computed(() => {
  const current = String(downForm.typeId ?? '')
  return downReasonOptions.value.find(item => String(item.value) === current)?.label || ''
})

const needScheduleCode = computed(() =>
  isTransferLabel(downTypeLabel.value) || isTransferReason(downReasonFlat, downForm.typeId),
)

const materialKey = (itemCode?: string, lotCode?: string) =>
  `${String(itemCode || '').trim()}@@${String(lotCode || '').trim()}`

/** 与物料点检一致：生产批号前两段作为 E10 工单号 */
const resolveMoNo = () => {
  const lotNo = String(processContext.lotNo || '').trim()
  if (!lotNo)
    return ''
  const arr = lotNo.split('-')
  if (arr.length < 2 || !arr[0] || !arr[1])
    return ''
  return `${arr[0]}-${arr[1]}`
}

const toPositiveNumber = (val: unknown) => {
  const n = Number(val)
  return Number.isFinite(n) ? n : 0
}

const formatNums = (val: unknown) => {
  const n = toPositiveNumber(val)
  if (!n)
    return '0'
  return String(n)
}

const formatOpTime = (val?: string) => {
  if (!val)
    return '-'
  return String(val).replace('T', ' ').slice(0, 19)
}

/** 按品号+批号汇总领料数量 */
const buildIssueSummary = (lines: E10ArrivalItem[]) => {
  const map = new Map<string, { itemCode: string, lotCode: string, e10Nums: number, mb005?: string }>()
  for (const line of lines) {
    const itemCode = String(line.itemCode || '').trim()
    const lotCode = String(line.lotCode || '').trim()
    if (!itemCode || !lotCode)
      continue
    const key = materialKey(itemCode, lotCode)
    const prev = map.get(key)
    const add = toPositiveNumber(line.nums)
    const mb005 = String(line.mb005 || '').trim()
    if (prev) {
      prev.e10Nums += add
      if (!prev.mb005 && mb005)
        prev.mb005 = mb005
    }
    else {
      map.set(key, { itemCode, lotCode, e10Nums: add, mb005: mb005 || undefined })
    }
  }
  return [...map.values()]
}

/** 同品号合并：与物料点检一致，首行写 rowspan，后续行置 0 */
const applyItemCodeRowSpan = (rows: MesMaterialDisplayRow[]) => {
  const rowspanMap = new Map<string, number>()
  rows.forEach((item) => {
    const key = String(item.itemCode || '').trim()
    rowspanMap.set(key, (rowspanMap.get(key) || 0) + 1)
  })
  const seen = new Set<string>()
  rows.forEach((item) => {
    const key = String(item.itemCode || '').trim()
    if (seen.has(key)) {
      item.itemCodeRowSpan = 0
      return
    }
    item.itemCodeRowSpan = rowspanMap.get(key) || 1
    seen.add(key)
  })
}

/** 合并发料 + 上下料为展平列表 */
const rebuildDisplayList = () => {
  const upsByMaterial = new Map<number, MesMaterialUp[]>()
  const downsByMaterial = new Map<number, MesMaterialDown[]>()
  upList.forEach((item) => {
    const id = Number(item.materialId)
    if (!id)
      return
    const arr = upsByMaterial.get(id) || []
    arr.push(item)
    upsByMaterial.set(id, arr)
  })
  downList.forEach((item) => {
    const id = Number(item.materialId)
    if (!id)
      return
    const arr = downsByMaterial.get(id) || []
    arr.push(item)
    downsByMaterial.set(id, arr)
  })

  const sortedMaterials = [...materialList].sort((a, b) => {
    const mb005Cmp = String(a.mb005 || '').localeCompare(String(b.mb005 || ''), 'zh-CN')
    if (mb005Cmp !== 0)
      return mb005Cmp
    const codeCmp = String(a.itemCode || '').localeCompare(String(b.itemCode || ''), 'zh-CN')
    if (codeCmp !== 0)
      return codeCmp
    return String(a.lotCode || '').localeCompare(String(b.lotCode || ''), 'zh-CN')
  })

  const rows: MesMaterialDisplayRow[] = []
  sortedMaterials.forEach((material) => {
    const materialId = Number(material.id)
    const ops: Array<{
      kind: 'up' | 'down'
      id?: number
      nums?: number | string
      createBy?: string
      createTime?: string
      typeName?: string
      scheduleCode?: string
    }> = []

    const ups = (upsByMaterial.get(materialId) || []).slice().sort((a, b) => {
      return String(a.createTime || '').localeCompare(String(b.createTime || ''))
    })
    const downs = (downsByMaterial.get(materialId) || []).slice().sort((a, b) => {
      return String(a.createTime || '').localeCompare(String(b.createTime || ''))
    })
    ups.forEach(item => ops.push({
      kind: 'up',
      id: item.id,
      nums: item.nums,
      createBy: item.createBy,
      createTime: item.createTime,
    }))
    downs.forEach(item => ops.push({
      kind: 'down',
      id: item.id,
      nums: item.nums,
      createBy: item.createBy,
      createTime: item.createTime,
      typeName: item.typeName,
      scheduleCode: item.scheduleCode,
    }))

    const span = Math.max(ops.length, 1)
    if (!ops.length) {
      rows.push({
        rowKey: `m-${materialId || material.itemCode}-${material.lotCode}`,
        materialId: material.id,
        itemCode: material.itemCode,
        itemName: material.itemName,
        lotCode: material.lotCode,
        moNo: material.moNo,
        nums: material.nums,
        e10Nums: material.e10Nums,
        mb005: material.mb005,
        materialRowSpan: 1,
        showActions: true,
        opKind: '',
        opTypeLabel: '',
        opNums: '',
        opCreateBy: '',
        opCreateTime: '',
        downTypeName: '',
        scheduleCode: '',
      })
      return
    }

    ops.forEach((op, idx) => {
      rows.push({
        rowKey: `${op.kind}-${op.id || idx}-${materialId}`,
        materialId: material.id,
        itemCode: material.itemCode,
        itemName: material.itemName,
        lotCode: material.lotCode,
        moNo: material.moNo,
        nums: material.nums,
        e10Nums: material.e10Nums,
        mb005: material.mb005,
        materialRowSpan: idx === 0 ? span : 0,
        showActions: idx === 0,
        opKind: op.kind,
        opTypeLabel: op.kind === 'up' ? '上料' : '下料',
        opNums: op.nums,
        opCreateBy: op.createBy,
        opCreateTime: op.createTime,
        downTypeName: op.kind === 'down' ? (op.typeName || '') : '',
        scheduleCode: op.kind === 'down' ? (op.scheduleCode || '') : '',
      })
    })
  })

  applyItemCodeRowSpan(rows)
  displayList.length = 0
  displayList.push(...rows)
}

/** 品号列按同品号 rowspan；批号/发料量/上料/下料按发料组 rowspan */
const handleSpan = (params: SpanMethodParams) => {
  const prop = params.column.prop
  if (prop === 'itemCode' || prop === 'itemName') {
    const rowspan = params.row.itemCodeRowSpan ?? 1
    return {
      rowspan,
      colspan: rowspan > 0 ? 1 : 0,
    }
  }
  if (prop === 'lotCode' || prop === 'e10Nums' || prop === 'nums' || prop === 'upAction' || prop === 'downAction') {
    const rowspan = params.row.materialRowSpan ?? 1
    return {
      rowspan,
      colspan: rowspan > 0 ? 1 : 0,
    }
  }
  return {
    rowspan: 1,
    colspan: 1,
  }
}

const loadIssueReceipts = async (opts?: { silent?: boolean, manageLoading?: boolean }) => {
  const silent = !!opts?.silent
  const manageLoading = opts?.manageLoading !== false
  const moNo = resolveMoNo()
  if (!moNo) {
    issueLines.length = 0
    if (!silent)
      toast.error('无法解析工单号，请确认生产批')
    return [] as E10ArrivalItem[]
  }
  if (manageLoading)
    issueLoading.value = true
  try {
    const res: any = await http.get('/e10/allIssueReceiptD', { moNo }, { skipLoading: silent })
    const list: E10ArrivalItem[] = Array.isArray(res) ? res : (res?.data || [])
    const issueList = list.filter(item => String(item.docNo || '').startsWith(ISSUE_DOC_PREFIX))
    issueLines.length = 0
    issueLines.push(...issueList)
    if (!issueList.length && !silent)
      toast.error('未查询到领料单')
    return issueList
  }
  catch (err) {
    console.error('[mesLotDayLine material] load issue receipt failed', err)
    if (!silent)
      toast.error('查询领料单失败')
    return [] as E10ArrivalItem[]
  }
  finally {
    if (manageLoading)
      issueLoading.value = false
  }
}

/** 仅补充品类 mb005，发料量以表字段 e10Nums 为准 */
const mergeMb005OntoList = (summary: { itemCode: string, lotCode: string, mb005?: string }[]) => {
  const map = new Map(summary.map(item => [materialKey(item.itemCode, item.lotCode), item]))
  materialList.forEach((row) => {
    const hit = map.get(materialKey(row.itemCode, row.lotCode))
    if (hit?.mb005)
      row.mb005 = hit.mb005
  })
  rebuildDisplayList()
}

const loadDownReasons = async () => {
  try {
    const res = await http.get<ApiResult<SysTreeData[]>>('/system/treeData/all', { type: DOWN_REASON_TREE_TYPE }, { skipLoading: true })
    const list = Array.isArray(res) ? res : (res?.data || [])
    downReasonFlat.length = 0
    downReasonFlat.push(...list)
    downReasonOptions.value = flattenTreeSelectOptions(toTree(list as SysTreeData[]))
  }
  catch (err) {
    console.error('[mesLotDayLine material] load down reasons failed', err)
  }
}

const loadMaterials = async () => {
  const moNo = resolveMoNo()
  if (!moNo)
    return
  const res = await http.get<ApiResult<MesMaterial[]>>('/production/mesMaterial/list', { moNo })
  materialList.length = 0
  materialList.push(...(res?.data || []).map(row => ({
    ...row,
    nums: row.nums == null ? '' : String(row.nums),
    e10Nums: row.e10Nums == null ? '' : String(row.e10Nums),
  })))
}

const loadOps = async () => {
  const lotNo = String(processContext.lotNo || '').trim()
  if (!lotNo) {
    upList.length = 0
    downList.length = 0
    rebuildDisplayList()
    return
  }
  const [upRes, downRes] = await Promise.all([
    http.get<ApiResult<MesMaterialUp[]>>('/production/mesMaterialUp/list', { lotNo }),
    http.get<ApiResult<MesMaterialDown[]>>('/production/mesMaterialDown/list', { lotNo }),
  ])
  upList.length = 0
  upList.push(...(upRes?.data || []))
  downList.length = 0
  downList.push(...(downRes?.data || []))
  rebuildDisplayList()
}

const applyDayLine = async (item?: MesLotDayLine | number) => {
  if (typeof item === 'number') {
    await loadDayLineById(item)
    return
  }
  const id = resolveDayLineId(item)
  if (!id)
    return
  if (item)
    Object.assign(processContext, item)
  lotDayId.value = id
  await loadMaterials()
  await loadOps()
  const lines = await loadIssueReceipts({ silent: true })
  mergeMb005OntoList(buildIssueSummary(lines))
}

const loadDayLineById = async (id: number) => {
  try {
    const res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (res.code === 200 && res.data)
      await applyDayLine(res.data)
    else
      toast.error(res.msg || '加载生产批班次失败')
  }
  catch (err) {
    console.error('[mesLotDayLine material] load day line failed', err)
    toast.error('加载生产批班次失败')
  }
}

/**
 * 同步 E10 最新领料单到 t_mes_material：
 * 品号+批号+工单不存在则追加，存在则数量不一致时更新
 */
const syncFromIssue = async () => {
  if (issueLoading.value)
    return
  const moNo = resolveMoNo()
  if (!moNo) {
    toast.error('无法解析工单号，请确认生产批')
    return
  }
  issueLoading.value = true
  try {
    const res = await http.post<ApiResult<{
      inserted?: number
      updated?: number
      unchanged?: number
      total?: number
    }>>('/production/mesMaterial/syncFromIssue', { moNo })
    if (res.code !== 200) {
      toast.error(res.msg || '同步领料单失败')
      return
    }
    const data = res.data || {}
    const inserted = Number(data.inserted || 0)
    const updated = Number(data.updated || 0)
    const unchanged = Number(data.unchanged || 0)
    toast.success(`同步完成：新增 ${inserted}，更新 ${updated}，未变 ${unchanged}`)
    await loadMaterials()
    await loadOps()
    const lines = await loadIssueReceipts({ silent: true, manageLoading: false })
    mergeMb005OntoList(buildIssueSummary(lines))
  }
  catch (err) {
    console.error('[mesLotDayLine material] sync from issue failed', err)
    toast.error('同步领料单失败')
  }
  finally {
    issueLoading.value = false
  }
}

const findMaterialById = (materialId?: number) => {
  if (!materialId)
    return null
  return materialList.find(item => Number(item.id) === Number(materialId)) || null
}

const openUpPopup = (row: MesMaterialDisplayRow) => {
  const material = findMaterialById(row.materialId)
  if (!material?.id) {
    toast.error('发料记录无效')
    return
  }
  const remain = calcRemainUp(material.e10Nums, material.nums)
  if (remain <= 0) {
    toast.error('sap库存已达e10发料量，不可再上料')
    return
  }
  activeMaterial.value = material
  scanSeq.value = ''
  upForm.nums = String(remain)
  showUpPopup.value = true
}

/**
 * 条码：品号#批号#序号#上数量
 * 匹配发料记录后打开上料弹框并带入数量，仍需手动确认
 */
const applyScanUp = (raw: string) => {
  const text = String(raw || '').trim().replace(/＃/g, '#')
  if (!text) {
    toast.error('扫码结果为空')
    return
  }
  const parts = text.split('#').map(item => item.trim())
  if (parts.length < 4) {
    toast.error('条码格式应为 品号#批号#序号#数量')
    return
  }
  const [itemCode, lotCode, seq, numsText] = parts
  if (!itemCode || !lotCode) {
    toast.error('条码品号或批号为空')
    return
  }
  const nums = toPositiveNumber(numsText)
  if (nums <= 0) {
    toast.error('条码上料数量无效')
    return
  }
  const material = materialList.find(item =>
    String(item.itemCode || '').trim() === itemCode
    && String(item.lotCode || '').trim() === lotCode,
  ) || null
  if (!material?.id) {
    toast.error(`未找到发料记录 ${itemCode}/${lotCode}，请先同步领料单`)
    return
  }
  const remain = calcRemainUp(material.e10Nums, material.nums)
  if (remain <= 0) {
    toast.error('sap库存已达e10发料量，不可再上料')
    return
  }
  activeMaterial.value = material
  scanSeq.value = seq
  upForm.nums = String(nums)
  showUpPopup.value = true
}

const scanMaterialUp = async () => {
  try {
    const res = await scanCode({
      scanType: ['barCode', 'qrCode'],
    })
    applyScanUp(String(res?.result || ''))
  }
  catch (err) {
    const msg = String((err as { errMsg?: string })?.errMsg || '')
    if (msg.includes('cancel'))
      return
    toast.error('扫码失败')
  }
}

const openBatchUpPopup = () => {
  if (!materialList.length) {
    toast.error('暂无发料记录，请先同步领料单')
    return
  }
  const lotNo = String(processContext.lotNo || '').trim()
  if (!lotNo) {
    toast.error('生产批不能为空')
    return
  }
  batchUpRows.length = 0
  materialList.forEach((item) => {
    if (!item.id)
      return
    const e10 = item.e10Nums == null || item.e10Nums === '' ? '0' : String(item.e10Nums)
    const sap = item.nums == null || item.nums === '' ? '0' : String(item.nums)
    const remain = calcRemainUp(e10, sap)
    batchUpRows.push({
      materialId: Number(item.id),
      itemCode: String(item.itemCode || ''),
      itemName: String(item.itemName || ''),
      lotCode: String(item.lotCode || ''),
      e10Nums: e10,
      sapNums: sap,
      remainNums: String(remain),
      nums: remain > 0 ? String(remain) : '',
    })
  })
  if (!batchUpRows.length) {
    toast.error('暂无可上料的发料记录')
    return
  }
  if (!batchUpRows.some(row => toPositiveNumber(row.remainNums) > 0)) {
    toast.error('全部物料sap库存已达e10发料量，无需上料')
    return
  }
  showBatchUpPopup.value = true
}

const closeBatchUpPopup = () => {
  showBatchUpPopup.value = false
}

const submitBatchUp = async () => {
  if (batchUpLoading.value)
    return
  const lotNo = String(processContext.lotNo || '').trim()
  if (!lotNo) {
    toast.error('生产批不能为空')
    return
  }
  for (const row of batchUpRows) {
    const upNums = toPositiveNumber(row.nums)
    if (upNums <= 0)
      continue
    const remain = toPositiveNumber(row.remainNums)
    if (upNums > remain) {
      toast.error(`${row.itemCode}/${row.lotCode}：上料量不可超过剩余可上量 ${remain}`)
      return
    }
  }
  const payload = batchUpRows
    .map(row => ({
      materialId: row.materialId,
      lotNo,
      nums: toPositiveNumber(row.nums),
    }))
    .filter(row => row.nums > 0)
  if (!payload.length) {
    toast.error('请至少填写一条上料数量')
    return
  }
  batchUpLoading.value = true
  try {
    const res = await http.post<ApiResult<{ inserted?: number }>>('/production/mesMaterialUp/batchAdd', payload)
    if (res.code !== 200) {
      toast.error(res.msg || '批量上料失败')
      return
    }
    toast.success(`批量上料成功：${Number(res.data?.inserted || payload.length)} 条`)
    closeBatchUpPopup()
    await reloadMaterialsAndOps()
  }
  catch (err) {
    console.error('[mesLotDayLine material] batch up failed', err)
    toast.error('批量上料失败')
  }
  finally {
    batchUpLoading.value = false
  }
}

const openDownPopup = (row: MesMaterialDisplayRow) => {
  const material = findMaterialById(row.materialId)
  if (!material?.id) {
    toast.error('发料记录无效')
    return
  }
  const sap = toPositiveNumber(material.nums)
  if (sap <= 0) {
    toast.error('sap库存为0，不可下料')
    return
  }
  activeMaterial.value = material
  downForm.nums = String(sap)
  downForm.typeId = ''
  downForm.scheduleCode = ''
  showDownPopup.value = true
}

const closeUpPopup = () => {
  showUpPopup.value = false
  activeMaterial.value = null
  scanSeq.value = ''
}

const closeDownPopup = () => {
  showDownPopup.value = false
  activeMaterial.value = null
}

const onDownTypeConfirm = () => {
  if (!needScheduleCode.value)
    downForm.scheduleCode = ''
}

const submitUp = async () => {
  if (submitLoading.value)
    return
  const material = activeMaterial.value
  if (!material?.id) {
    toast.error('发料记录无效')
    return
  }
  const nums = toPositiveNumber(upForm.nums)
  if (nums <= 0) {
    toast.error('请输入上料数量')
    return
  }
  const remain = calcRemainUp(material.e10Nums, material.nums)
  if (nums > remain) {
    toast.error(`上料量不可超过剩余可上量 ${remain}`)
    return
  }
  const lotNo = String(processContext.lotNo || '').trim()
  if (!lotNo) {
    toast.error('生产批不能为空')
    return
  }
  submitLoading.value = true
  try {
    const res = await http.post<ApiResult<MesMaterialUp>>('/production/mesMaterialUp', {
      materialId: material.id,
      lotNo,
      nums,
    })
    if (res.code !== 200) {
      toast.error(res.msg || '上料失败')
      return
    }
    toast.success('上料成功')
    closeUpPopup()
    await reloadMaterialsAndOps()
  }
  catch (err) {
    console.error('[mesLotDayLine material] submit up failed', err)
    toast.error('上料失败')
  }
  finally {
    submitLoading.value = false
  }
}

const submitDown = async () => {
  if (submitLoading.value)
    return
  const material = activeMaterial.value
  if (!material?.id) {
    toast.error('发料记录无效')
    return
  }
  const nums = toPositiveNumber(downForm.nums)
  if (nums <= 0) {
    toast.error('请输入下料数量')
    return
  }
  const sap = toPositiveNumber(material.nums)
  if (nums > sap) {
    toast.error(`下料量不可超过sap库存量 ${sap}`)
    return
  }
  if (!downForm.typeId) {
    toast.error('请选择下料类型')
    return
  }
  const scheduleCode = String(downForm.scheduleCode || '').trim()
  if (needScheduleCode.value && !scheduleCode) {
    toast.error('转工单请填写转工单号')
    return
  }
  const lotNo = String(processContext.lotNo || '').trim()
  if (!lotNo) {
    toast.error('生产批不能为空')
    return
  }
  submitLoading.value = true
  try {
    const res = await http.post<ApiResult<MesMaterialDown>>('/production/mesMaterialDown', {
      materialId: material.id,
      lotNo,
      nums,
      typeId: Number(downForm.typeId),
      scheduleCode: needScheduleCode.value ? scheduleCode : undefined,
    })
    if (res.code !== 200) {
      toast.error(res.msg || '下料失败')
      return
    }
    toast.success('下料成功')
    closeDownPopup()
    await reloadMaterialsAndOps()
  }
  catch (err) {
    console.error('[mesLotDayLine material] submit down failed', err)
    toast.error('下料失败')
  }
  finally {
    submitLoading.value = false
  }
}

const openIssueDetail = async (row: MesMaterialDisplayRow) => {
  const itemCode = String(row.itemCode || '').trim()
  const lotCode = String(row.lotCode || '').trim()
  if (!itemCode || !lotCode) {
    toast.error('品号/批号不完整')
    return
  }
  detailTitle.value = `${itemCode} / ${lotCode}`
  detailRows.length = 0
  showIssueDetail.value = true

  // 优先用缓存；无缓存则实时查
  let lines = issueLines.filter(
    item => String(item.itemCode || '').trim() === itemCode
      && String(item.lotCode || '').trim() === lotCode,
  )
  if (!lines.length) {
    detailLoading.value = true
    try {
      const moNo = resolveMoNo()
      if (!moNo) {
        toast.error('无法解析工单号')
        return
      }
      const res: any = await http.get('/e10/allIssueReceiptD', { moNo, itemCode, lotCode }, { skipLoading: true })
      const list: E10ArrivalItem[] = Array.isArray(res) ? res : (res?.data || [])
      lines = list.filter(item => String(item.docNo || '').startsWith(ISSUE_DOC_PREFIX))
    }
    catch (err) {
      console.error('[mesLotDayLine material] load issue detail failed', err)
      toast.error('查询领料明细失败')
      return
    }
    finally {
      detailLoading.value = false
    }
  }
  detailRows.push(...lines)
}

const closeIssueDetail = () => {
  showIssueDetail.value = false
}

let eventChannel: UniApp.EventChannel | null = null

onLoad((options) => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', applyDayLine)

  void loadDownReasons()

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
    <view class="context-card">
      <view class="context-row">
        <text class="context-label">生产线</text>
        <text class="context-value">{{ contextDisplay.lineNo }}</text>
      </view>
      <view class="context-row">
        <text class="context-label">生产批</text>
        <text class="context-value">{{ contextDisplay.lotNo }}</text>
      </view>
      <view class="context-row">
        <text class="context-label">批号</text>
        <text class="context-value">{{ contextDisplay.lotCode }}</text>
      </view>
      <view class="context-row">
        <text class="context-label">品号</text>
        <text class="context-value">{{ contextDisplay.itemCode }}</text>
      </view>
      <view class="context-row">
        <text class="context-label">品名</text>
        <text class="context-value">{{ contextDisplay.itemName }}</text>
      </view>
    </view>

    <view class="action-bar">
      <wd-button
        size="small"
        :loading="issueLoading"
        @click="syncFromIssue"
      >
        同步领料单
      </wd-button>
      <wd-button
        size="small"
        plain
        :loading="batchUpLoading"
        @click="openBatchUpPopup"
      >
        批量上料
      </wd-button>
      <view class="scan-entry" @click="scanMaterialUp">
        <wd-icon name="scan" size="18px" color="#2563eb" />
        <text>扫码上料</text>
      </view>
      <text class="action-tip">默认可按 e10 发料量整批上料</text>
    </view>

    <view v-if="!displayList.length" class="material-empty">
      暂无发料记录，请点击上方按钮同步领料单
    </view>
    <wd-table v-else :data="displayList" :span-method="handleSpan" class="material-table">
      <wd-table-column prop="itemCode" label="品号" align="center" :width="150" />
      <wd-table-column prop="itemName" label="品名" align="center" :width="240">
        <template #value="{ row }">
          {{ row.itemName || '-' }}
        </template>
      </wd-table-column>
      <wd-table-column prop="lotCode" label="批号" align="center" :width="180" />
      <wd-table-column prop="e10Nums" label="e10发料量" align="center" :width="140">
        <template #value="{ row }">
          <text class="col-link" @click="openIssueDetail(row)">
            {{ formatNums(row.e10Nums) }}
          </text>
        </template>
      </wd-table-column>
      <wd-table-column prop="nums" label="生产用量" align="center" :width="140">
        <template #value="{ row }">
          {{ row.nums === '' || row.nums == null ? '-' : formatNums(row.nums) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="upAction" label="上料" align="center" :width="80">
        <template #value="{ row }">
          <view v-if="row.showActions" class="action-icons">
            <view class="action-icon action-icon--up" @click.stop="openUpPopup(row)">
              <wd-icon name="caret-up" size="18px" color="#2563eb" />
            </view>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="downAction" label="下料" align="center" :width="80">
        <template #value="{ row }">
          <view v-if="row.showActions" class="action-icons">
            <view class="action-icon action-icon--down" @click.stop="openDownPopup(row)">
              <wd-icon name="caret-down" size="18px" color="#dc2626" />
            </view>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="opTypeLabel" label="类型" align="center" :width="90">
        <template #value="{ row }">
          <text :class="row.opKind === 'up' ? 'tag-up' : (row.opKind === 'down' ? 'tag-down' : '')">
            {{ row.opTypeLabel || '-' }}
          </text>
        </template>
      </wd-table-column>
      <wd-table-column prop="opNums" label="数量" align="center" :width="100">
        <template #value="{ row }">
          {{ row.opNums === '' || row.opNums == null ? '-' : formatNums(row.opNums) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="opCreateBy" label="操作人" align="center" :width="120">
        <template #value="{ row }">
          {{ row.opCreateBy || '-' }}
        </template>
      </wd-table-column>
      <wd-table-column prop="opCreateTime" label="操作时间" align="center" :width="180">
        <template #value="{ row }">
          {{ formatOpTime(row.opCreateTime) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="downTypeName" label="下料类型" align="center" :width="160">
        <template #value="{ row }">
          {{ row.downTypeName || '-' }}
        </template>
      </wd-table-column>
      <wd-table-column prop="scheduleCode" label="转工单号" align="center" :width="160">
        <template #value="{ row }">
          {{ row.scheduleCode || '-' }}
        </template>
      </wd-table-column>
    </wd-table>
  </view>

  <wd-popup v-model="showUpPopup" position="center" closable round custom-style="width: 86%; max-width: 720rpx;">
    <view class="form-popup">
      <view class="form-popup__title">上料</view>
      <view class="form-popup__meta">
        {{ activeMaterial?.itemCode || '-' }} {{ activeMaterial?.itemName || '' }} / {{ activeMaterial?.lotCode || '-' }}
      </view>
      <view v-if="scanSeq" class="form-popup__meta">
        序号 {{ scanSeq }}
      </view>
      <view class="form-row">
        <text class="form-label">数量</text>
        <wd-input v-model="upForm.nums" type="digit" clearable placeholder="请输入上料数量" no-border />
      </view>
      <view class="form-popup__actions">
        <wd-button plain block @click="closeUpPopup">取消</wd-button>
        <wd-button block type="primary" :loading="submitLoading" @click="submitUp">确定</wd-button>
      </view>
    </view>
  </wd-popup>

  <wd-popup
    v-model="showBatchUpPopup"
    position="bottom"
    closable
    safe-area-inset-bottom
    custom-style="border-radius: 24rpx 24rpx 0 0; max-height: 78vh;"
  >
    <view class="batch-popup">
      <view class="batch-popup__title">批量上料</view>
      <view class="batch-popup__tip">默认带入剩余可上量（e10发料-sap库存），改成 0/空则跳过</view>
      <scroll-view scroll-y class="batch-scroll">
        <view class="batch-head">
          <text class="b-col b-item">品号</text>
          <text class="b-col b-name">品名</text>
          <text class="b-col b-lot">批号</text>
          <text class="b-col b-e10">e10发料</text>
          <text class="b-col b-sap">sap库存</text>
          <text class="b-col b-remain">可上</text>
          <text class="b-col b-nums">上料量</text>
        </view>
        <view
          v-for="row in batchUpRows"
          :key="row.materialId"
          class="batch-row"
        >
          <text class="b-col b-item">{{ row.itemCode || '-' }}</text>
          <text class="b-col b-name">{{ row.itemName || '-' }}</text>
          <text class="b-col b-lot">{{ row.lotCode || '-' }}</text>
          <text class="b-col b-e10">{{ formatNums(row.e10Nums) }}</text>
          <text class="b-col b-sap">{{ formatNums(row.sapNums) }}</text>
          <text class="b-col b-remain">{{ formatNums(row.remainNums) }}</text>
          <view class="b-col b-nums">
            <wd-input v-model="row.nums" type="digit" clearable no-border placeholder="0" />
          </view>
        </view>
      </scroll-view>
      <view class="batch-popup__actions">
        <wd-button plain block @click="closeBatchUpPopup">取消</wd-button>
        <wd-button block type="primary" :loading="batchUpLoading" @click="submitBatchUp">确定上料</wd-button>
      </view>
    </view>
  </wd-popup>

  <wd-popup v-model="showDownPopup" position="center" closable round custom-style="width: 86%; max-width: 720rpx;">
    <view class="form-popup">
      <view class="form-popup__title">下料</view>
      <view class="form-popup__meta">
        {{ activeMaterial?.itemCode || '-' }} {{ activeMaterial?.itemName || '' }} / {{ activeMaterial?.lotCode || '-' }}
      </view>
      <view class="form-row">
        <text class="form-label">数量</text>
        <wd-input v-model="downForm.nums" type="digit" clearable placeholder="请输入下料数量" no-border />
      </view>
      <view class="form-row form-row--link" @click="showDownTypePicker = true">
        <text class="form-label">下料类型</text>
        <text class="form-value" :class="{ placeholder: !downTypeLabel }">
          {{ downTypeLabel || '请选择' }}
        </text>
        <wd-icon name="arrow-right" size="16px" color="#c0c4cc" />
      </view>
      <view v-if="needScheduleCode" class="form-row">
        <text class="form-label">转工单号</text>
        <wd-input v-model="downForm.scheduleCode" clearable placeholder="请输入转工单号" no-border />
      </view>
      <view class="form-popup__actions">
        <wd-button plain block @click="closeDownPopup">取消</wd-button>
        <wd-button block type="primary" :loading="submitLoading" @click="submitDown">确定</wd-button>
      </view>
    </view>
  </wd-popup>

  <wd-select-picker
    v-model="downForm.typeId"
    v-model:visible="showDownTypePicker"
    type="radio"
    title="下料类型"
    :columns="downReasonOptions"
    @confirm="onDownTypeConfirm"
  />

  <view v-if="showIssueDetail" class="detail-mask" @click="closeIssueDetail">
    <view class="detail-panel" @click.stop>
      <view class="detail-header">
        <text class="detail-title">领料来源</text>
        <text class="detail-sub">{{ detailTitle }}</text>
        <view class="detail-close" @click="closeIssueDetail">
          <wd-icon name="close" size="18px" color="#606266" />
        </view>
      </view>
      <view v-if="detailLoading" class="detail-empty">
        加载中...
      </view>
      <view v-else-if="!detailRows.length" class="detail-empty">
        暂无领料记录
      </view>
      <scroll-view v-else scroll-y class="detail-scroll">
        <view class="detail-head">
          <text class="d-col d-doc">领料单</text>
          <text class="d-col d-nums">数量</text>
          <text class="d-col d-by">操作人</text>
          <text class="d-col d-time">时间</text>
        </view>
        <view
          v-for="(item, idx) in detailRows"
          :key="`${item.docNo}-${idx}`"
          class="detail-row"
        >
          <text class="d-col d-doc">{{ item.docNo || '-' }}</text>
          <text class="d-col d-nums">{{ formatNums(item.nums) }}</text>
          <text class="d-col d-by">{{ item.createBy || '-' }}</text>
          <text class="d-col d-time">{{ item.createDate || item.createTime || '-' }}</text>
        </view>
      </scroll-view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page-wrap {
  padding: 20rpx 24rpx 40rpx;
  color: #303133;
}
.context-card {
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: #ffffff;
  margin-bottom: 16rpx;
}
.context-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 6rpx 0;
}
.context-label {
  width: 120rpx;
  color: #606266;
  font-size: 26rpx;
}
.context-value {
  flex: 1;
  color: #303133;
  font-size: 28rpx;
  font-weight: 500;
}
.action-bar {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 12rpx 16rpx;
  margin-bottom: 16rpx;
  border-radius: 12rpx;
  background: #ffffff;
}
.scan-entry {
  display: flex;
  align-items: center;
  gap: 6rpx;
  height: 56rpx;
  padding: 0 16rpx;
  border-radius: 8rpx;
  background: #eff6ff;
  color: #2563eb;
  font-size: 24rpx;
}
.action-tip {
  flex: 1;
  min-width: 0;
  color: #909399;
  font-size: 22rpx;
  text-align: right;
}
.batch-popup {
  padding: 24rpx 24rpx 32rpx;
  box-sizing: border-box;
}
.batch-popup__title {
  font-size: 30rpx;
  font-weight: 600;
  color: #303133;
}
.batch-popup__tip {
  margin-top: 8rpx;
  margin-bottom: 16rpx;
  font-size: 24rpx;
  color: #909399;
}
.batch-scroll {
  max-height: 52vh;
}
.batch-head,
.batch-row {
  display: flex;
  align-items: center;
  min-width: 1260rpx;
}
.batch-head {
  background: #f5f7fa;
  font-size: 24rpx;
  font-weight: 600;
  color: #303133;
}
.batch-row {
  min-height: 80rpx;
  border-bottom: 1px solid #ebeef5;
}
.b-col {
  padding: 10rpx 8rpx;
  text-align: center;
  box-sizing: border-box;
  font-size: 24rpx;
  color: #303133;
}
.b-item { width: 180rpx; }
.b-name {
  width: 280rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.b-lot { width: 220rpx; }
.b-e10 { width: 140rpx; }
.b-sap { width: 140rpx; }
.b-remain { width: 120rpx; color: #2563eb; }
.b-nums {
  width: 200rpx;
  :deep(.wd-input) {
    background: #f5f7fa;
    border-radius: 8rpx;
    padding: 0 8rpx;
  }
}
.batch-popup__actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16rpx;
  margin-top: 24rpx;
}
.material-table {
  background: #ffffff;
  border-radius: 12rpx;
  overflow: hidden;
}
.material-empty {
  padding: 48rpx 0;
  text-align: center;
  color: #606266;
  font-size: 26rpx;
  background: #ffffff;
  border-radius: 12rpx;
}
.col-link {
  color: #1d4ed8;
  font-weight: 500;
}
.action-icons {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
}
.action-icon {
  width: 44rpx;
  height: 44rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8rpx;
  background: #f5f7fa;
}
.action-icon--up {
  background: #eff6ff;
}
.action-icon--down {
  background: #fef2f2;
}
.tag-up {
  color: #2563eb;
  font-weight: 500;
}
.tag-down {
  color: #dc2626;
  font-weight: 500;
}
.form-popup {
  padding: 28rpx 28rpx 32rpx;
}
.form-popup__title {
  font-size: 30rpx;
  font-weight: 600;
  color: #303133;
}
.form-popup__meta {
  margin-top: 8rpx;
  margin-bottom: 20rpx;
  font-size: 24rpx;
  color: #909399;
  word-break: break-all;
}
.form-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
  min-height: 72rpx;
  padding: 8rpx 0;
  border-bottom: 1px solid #ebeef5;
}
.form-row--link {
  cursor: pointer;
}
.form-label {
  width: 140rpx;
  flex-shrink: 0;
  color: #606266;
  font-size: 26rpx;
}
.form-value {
  flex: 1;
  min-width: 0;
  color: #303133;
  font-size: 26rpx;
}
.form-value.placeholder {
  color: #c0c4cc;
}
.form-popup__actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16rpx;
  margin-top: 28rpx;
}
.detail-mask {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.detail-panel {
  width: 100%;
  max-height: 70vh;
  background: #ffffff;
  border-radius: 24rpx 24rpx 0 0;
  padding: 24rpx 24rpx 40rpx;
  box-sizing: border-box;
}
.detail-header {
  position: relative;
  padding-right: 48rpx;
  margin-bottom: 16rpx;
}
.detail-title {
  display: block;
  font-size: 30rpx;
  font-weight: 600;
  color: #303133;
}
.detail-sub {
  display: block;
  margin-top: 6rpx;
  font-size: 24rpx;
  color: #909399;
  word-break: break-all;
}
.detail-close {
  position: absolute;
  top: 0;
  right: 0;
  padding: 8rpx;
}
.detail-empty {
  padding: 48rpx 0;
  text-align: center;
  color: #909399;
  font-size: 26rpx;
}
.detail-scroll { max-height: 52vh; }
.detail-head,
.detail-row {
  display: flex;
  align-items: center;
  min-width: 900rpx;
}
.detail-head {
  background: #f5f7fa;
  font-size: 24rpx;
  font-weight: 600;
  color: #303133;
}
.detail-row {
  min-height: 72rpx;
  font-size: 24rpx;
  color: #303133;
  border-bottom: 1px solid #ebeef5;
}
.d-col {
  padding: 10rpx 8rpx;
  text-align: center;
  box-sizing: border-box;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.d-doc { width: 280rpx; }
.d-nums { width: 140rpx; }
.d-by { width: 160rpx; }
.d-time { width: 280rpx; }
</style>
