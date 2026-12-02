<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { MesLot } from '@/types/production/mesLot'
import type { MesLotBcpItem } from '@/types/production/mesLotBcp'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { Aql } from '@/types/qc/aql.'
import type { CpInspection } from '@/types/qc/cpInspection'
import type { CpStandard } from '@/types/qc/cpStandard'
import type { E10Lot } from '@/types/qc/e10Lot'
import type { QcFinishedOp } from '@/types/qc/finishedOp'
import { zodAdapter } from '@wot-ui/ui'
import { z } from 'zod'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

definePage({
  name: 'mesLotInspectionSave',
  style: {
    navigationBarTitleText: '巡检登记',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)
const itemArray = reactive<any[]>([])
const hasQbTest = computed(() => itemArray.some(item => item.label === '启泵测试'))
const qbArray = reactive<any[]>([])// 启泵测试
const jhlGroup = reactive<any[]>([])// 净含量多组（含半成品物料批、品号、上下限、比重）
const form = reactive<CpInspection>({
  id: undefined,
  dayId: undefined,
  lotNo: '',
  lotCode: '',
  opNo: '',
  remark: '',
  wgConclusion: '合格',
  gnConclusion: '合格',
})
const hasDropTest = computed(() => itemArray.some(item => String(item.label ?? '').includes('单品跌落测试')))
const DROP_TEST_REMARK_DEFAULT = '50公分跌倒一次，10pcs合格'
const applyDropTestRemarkDefault = () => {
  if (hasDropTest.value && !form.remark)
    form.remark = DROP_TEST_REMARK_DEFAULT
}
const currentMesLot = reactive<MesLot>({})// 生产批
const currentMaterialLot = reactive<E10Lot>({})// 物料批
const currentCpStandard = reactive<CpStandard>({})
const currentAql = reactive<Aql>({})
const zmArray = reactive<any[]>([])
const aqlArray = reactive<any[]>([])
const formRef = ref()
const schema = zodAdapter(
  z.object({
    lotCode: z.string().min(1, '请填写物料批'),
    opNo: z.string().min(1, '请选择工序'),
  }),
)
const VALID_OP_NOS = ['GZ', 'BZ']
const opNoOptions = [
  { label: 'GZ', value: 'GZ' },
  { label: 'BZ', value: 'BZ' },
]
const suppressOpNoLoad = ref(false)
const showOpNoPicker = ref(false)
const levelOptions = reactive<any[]>([])
const zmOptions = [
  { label: 'A', value: 'A', sampleNums: 2 },
  { label: 'B', value: 'B', sampleNums: 3 },
  { label: 'C', value: 'C', sampleNums: 5 },
  { label: 'D', value: 'D', sampleNums: 8 },
  { label: 'E', value: 'E', sampleNums: 13 },
  { label: 'F', value: 'F', sampleNums: 20 },
  { label: 'G', value: 'G', sampleNums: 32 },
  { label: 'H', value: 'H', sampleNums: 50 },
  { label: 'J', value: 'J', sampleNums: 80 },
  { label: 'K', value: 'K', sampleNums: 125 },
  { label: 'L', value: 'L', sampleNums: 200 },
  { label: 'M', value: 'M', sampleNums: 315 },
  { label: 'N', value: 'N', sampleNums: 500 },
  { label: 'P', value: 'P', sampleNums: 800 },
  { label: 'Q', value: 'Q', sampleNums: 1250 },
  { label: 'R', value: 'R', sampleNums: 2000 },
]
const tabs = reactive<any[]>([])
const currentTab = ref<string>('外观')
const gzlTypeOptions = [
  { label: '只填净重', value: '0' },
  { label: '净重+瓶重(毛重系统计算)', value: '1' },
  { label: '瓶重+毛重(净重系统计算)', value: '2' },
]
const currentDayId = ref<number>()// 当前页的生产日排班ID
const currentDayLine = reactive<MesLotDayLine>({})
const bcpList = reactive<any[]>([])// 生产批上的半成品配置（上下限、比重）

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

const computeGzlColumn = (groupItem: any, colIndex: number) => {
  const jhlArray = groupItem.jhlArray || []
  const bwRow = jhlArray.find((i: any) => i.value === 'bw')
  const gwRow = jhlArray.find((i: any) => i.value === 'gw')
  const nwRow = jhlArray.find((i: any) => i.value === 'nw')
  const vRow = jhlArray.find((i: any) => i.value === 'v')
  const key = `c_${colIndex}`

  const bw = Number(bwRow?.[key])
  const gw = Number(gwRow?.[key])
  const nw = Number(nwRow?.[key])

  let computedNw: number | undefined

  // gzlType=0: 只填净重 -> 直接使用净重，仅计算体积
  if (currentMaterialLot.gzlType === '0') {
    if (!Number.isNaN(nw))
      computedNw = nw
  }

  // gzlType=2: 瓶重 + 毛重 -> 净重 = 毛重 - 瓶重
  if (currentMaterialLot.gzlType === '2') {
    if (!Number.isNaN(bw) && !Number.isNaN(gw))
      computedNw = Number((gw - bw).toFixed(2))
  }

  // gzlType=1: 净重 + 瓶重 -> 毛重 = 净重 + 瓶重
  if (currentMaterialLot.gzlType === '1') {
    if (!Number.isNaN(bw) && !Number.isNaN(nw)) {
      const computedGw = Number((nw + bw).toFixed(2))
      if (gwRow)
        gwRow[key] = computedGw
      computedNw = nw
    }
  }

  if (nwRow)
    nwRow[key] = computedNw

  const gravity = Number(groupItem.gravity)
  if (vRow) {
    if (computedNw !== undefined && !Number.isNaN(gravity) && gravity !== 0)
      vRow[key] = Number((computedNw / gravity).toFixed(2))
    else
      vRow[key] = undefined
  }

  for (const row of jhlArray)
    computeGzlRow(row)
}

const recomputeJhlGroupGzl = (groupItem: any) => {
  const count = Number(currentMaterialLot.gzlCount || 0)
  for (let i = 1; i <= count; i++)
    computeGzlColumn(groupItem, i)
}

const applyBcpConfig = (groupItem: any, md003: string | number) => {
  const item = bcpList.find(row => String(row.md003) === String(md003))
  if (!item) {
    groupItem.md003 = md003
    groupItem.md001 = ''
    groupItem.mb002 = ''
    groupItem.unit = ''
    groupItem.upperLimit = ''
    groupItem.lowerLimit = ''
    groupItem.gravity = ''
    return
  }
  groupItem.md003 = md003
  groupItem.md001 = item.md001 ?? item.mb002 ?? ''
  groupItem.mb002 = item.mb002 ?? item.md001 ?? ''
  groupItem.unit = item.unit
  groupItem.upperLimit = item.upperLimit
  groupItem.lowerLimit = item.lowerLimit
  groupItem.gravity = item.gravity
  recomputeJhlGroupGzl(groupItem)
}

const getJhlGroupBcpLabel = (groupItem: any) => {
  if (!groupItem.md003)
    return '-'
  const name = groupItem.mb002 || groupItem.md001
  return name ? `${groupItem.md003} (${name})` : groupItem.md003
}

const tryAutoSelectOpNo = () => {
  if (form.opNo)
    return
  const opNo = currentMesLot.opNo
  if (opNo && VALID_OP_NOS.includes(opNo))
    form.opNo = opNo
}

const sortItemArray = (array: any[]) => {
  return array
    .sort((a, b) => {
      const typeCompare = String(a.type ?? '').localeCompare(String(b.type ?? ''), 'zh-CN')
      if (typeCompare !== 0)
        return typeCompare
      return String(a.label ?? '').localeCompare(String(b.label ?? ''), 'zh-CN')
    })
    .map(item => ({
      ...item,
      defectNums: item.defectNums ?? 0,
    }))
}

const rebuildQbArray = () => {
  qbArray.length = 0
  if (itemArray.some(item => item.label === '启泵测试')) {
    const qbRow: any = {}
    for (let i = 0; i < currentMaterialLot.qbCount; i++) {
      qbRow[`c_${i}`] = undefined
    }
    qbArray.push(qbRow)
  }
}

const resolveProductCode = () => {
  const mb005 = currentMesLot.mb005
  // 与后台 mesLotDayLine/detail 一致：mb005 可能是数字 102。
  // 若用 === '102'，会误走 productNo，导致 Pad/后台拉到不同 finishedOp，
  // 出现「Pad 有包装防护、后台没有」等项不一致。
  if (String(mb005) === '102')
    return currentMaterialLot.itemCode
  return currentMesLot.productNo
}

const loadCpStandardAndAql = async () => {
  const productCode = resolveProductCode()
  if (!productCode)
    return

  const cpStandardRes: ApiResult<CpStandard> = await http.get(`/qc/cpStandard/${productCode}`, undefined, { skipLoading: true })
  if (cpStandardRes.code !== 200 || !cpStandardRes.data)
    return

  const data = cpStandardRes.data
  Object.assign(currentCpStandard, data)
  if (!data.levelOptions)
    return

  levelOptions.length = 0
  levelOptions.push(...JSON.parse(data.levelOptions))
  const aqlRes: ApiResult<Aql> = await http.get('/qc/aql/1', undefined, { skipLoading: true })
  if (aqlRes.code !== 200 || !aqlRes.data)
    return

  const aqlData = aqlRes.data
  Object.assign(currentAql, aqlData)
  if (aqlData.zmArray) {
    zmArray.length = 0
    zmArray.push(...JSON.parse(aqlData.zmArray))
  }
  if (aqlData.aqlArray) {
    aqlArray.length = 0
    aqlArray.push(...JSON.parse(aqlData.aqlArray))
  }
}

const loadItemArrayByOpNo = async () => {
  const erpCode = resolveProductCode()
  if (!form.opNo || !erpCode)
    return

  const finishedOpRes: ApiResult<QcFinishedOp> = await http.get('/qc/finishedOp/getByParams', {
    erpCode,
    opNo: form.opNo,
  })
  const array: any[] = finishedOpRes.code === 200 && finishedOpRes.data?.itemArray
    ? JSON.parse(finishedOpRes.data.itemArray)
    : []
  itemArray.length = 0
  itemArray.push(...sortItemArray(array))
  for (const item of itemArray) {
    item.conclusion = null
  }

  rebuildQbArray()
  applyDropTestRemarkDefault()
}

watch(() => form.opNo, async (val) => {
  if (suppressOpNoLoad.value || !val)
    return
  await loadItemArrayByOpNo()
})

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
    for (let i = 1; i <= count; i++) {
      o[`c_${i}`] = undefined
    }
    result.push(o)
  }
  return result
}

const createJhlGroupItem = () => ({
  lotCode: '',
  itemCode: '',
  md003: '',
  md001: '',
  mb002: '',
  unit: '',
  gravity: '',
  upperLimit: '',
  lowerLimit: '',
  jhlArray: buildJhlArray(),
})

const parseDayLineBcpArray = (value?: string): MesLotBcpItem[] => {
  if (!value)
    return []
  try {
    const list = JSON.parse(value) as MesLotBcpItem[]
    return Array.isArray(list) ? list : []
  }
  catch {
    return []
  }
}

const getBcpItemKey = (item: { lotCode?: string, itemCode?: string, md003?: string }) => {
  return `${item.lotCode ?? ''}|${item.itemCode ?? item.md003 ?? ''}`
}

const createJhlGroupFromBcpItem = (bcpItem: MesLotBcpItem, saved?: any) => {
  const item: any = {
    lotCode: bcpItem.lotCode ?? '',
    itemCode: bcpItem.itemCode ?? '',
    md003: bcpItem.md003 ?? bcpItem.itemCode ?? '',
    md001: bcpItem.md001 ?? '',
    mb002: bcpItem.md001 ?? '',
    unit: bcpItem.unit ?? '',
    gravity: bcpItem.gravity ?? '',
    upperLimit: bcpItem.upperLimit ?? '',
    lowerLimit: bcpItem.lowerLimit ?? '',
    jhlArray: saved?.jhlArray?.length
      ? saved.jhlArray.map((row: any) => ({ ...row }))
      : buildJhlArray(),
  }
  if (item.gravity)
    recomputeJhlGroupGzl(item)
  return item
}

const migrateLegacyJhlData = (array: any[], bcpCode?: string) => {
  const isLegacyRows = array.some(row => ['gw', 'bw', 'nw', 'v'].includes(row.value))
  if (!isLegacyRows)
    return array

  const item: any = createJhlGroupItem()
  item.jhlArray = array.map(row => ({ ...row }))
  if (bcpCode) {
    item.md003 = bcpCode
    applyBcpConfig(item, bcpCode)
  }
  return [item]
}

const initJhlGroupFromDayLineBcpArray = (savedGroups?: any[]) => {
  jhlGroup.length = 0
  const bcpListFromDayLine = parseDayLineBcpArray(currentDayLine.bcpArray)
  if (!bcpListFromDayLine.length)
    return

  for (const bcpItem of bcpListFromDayLine) {
    const saved = savedGroups?.find(item => getBcpItemKey(item) === getBcpItemKey(bcpItem))
    jhlGroup.push(createJhlGroupFromBcpItem(bcpItem, saved))
  }
}

const loadDayLine = async (dayId?: number) => {
  if (!dayId)
    return

  const dayRes: ApiResult<MesLotDayLine> = await http.get(`/production/mesLotDayLine/${dayId}`)
  if (dayRes.code === 200 && dayRes.data)
    Object.assign(currentDayLine, dayRes.data)
}

const handleGzlInput = (groupItem: any, row: any, colIndex: number) => {
  computeGzlColumn(groupItem, colIndex)
}
const refreshConclusion = (key: string) => {
  let conclusion = '合格'
  for (const item of itemArray) {
    if (item.conclusion === '不合格') {
      conclusion = '不合格'
      break
    }
  }
  form[`${key}Conclusion`] = conclusion
}
const computeRow = (row: any, key: string) => {
  const o = levelOptions.find(i => i.label === row.defectLevel)
  row.conclusion = Number(row.defectNums ?? 0) <= Number(o[`${key}AcNums`]) ? '合格' : '不合格'
  refreshConclusion(key)
}
const removeItem = (row: any, key: string) => {
  const index = itemArray.indexOf(row)
  if (index < 0)
    return
  itemArray.splice(index, 1)
  refreshConclusion(key)
}
const conclusionFlag = (row: any, key: string) => {
  const o = levelOptions.find(i => i.label === row.defectLevel)
  return Number(row.defectNums ?? 0) <= Number(o[`${key}AcNums`])
}
const levelText = (defectLevel: string) => {
  return levelOptions.find(i => i.label === defectLevel)?.value ?? '-'
}
// 根据取样数量获取字码(大于等于当前取样数量且小于下一个取样数量)
const getZmKeyByNums = (nums: number) => {
  const value = Number(nums) || 0
  if (!zmOptions.length)
    return ''

  for (let i = 0; i < zmOptions.length; i++) {
    const current = Number(zmOptions[i].sampleNums) || 0
    const next = i < zmOptions.length - 1
      ? (Number(zmOptions[i + 1].sampleNums) || Number.POSITIVE_INFINITY)
      : Number.POSITIVE_INFINITY

    if (value >= current && value < next)
      return zmOptions[i].value
  }

  return value < (Number(zmOptions[0].sampleNums) || 0)
    ? ''
    : zmOptions[zmOptions.length - 1].value
}
const confirmLot = async (params: { lotNo: string, lotCode: string }) => {
  const e10LotRes: ApiResult<E10Lot> = await http.get(`/qc/e10Lot/getByParams`, { lotNo: params.lotNo, lotCode: params.lotCode })
  if (e10LotRes.code === 200 && e10LotRes.data) {
    Object.assign(currentMaterialLot, e10LotRes.data)
  }

  await loadCpStandardAndAql()

  const wgNums = Number(currentMaterialLot?.wgNums ?? 0) || 0
  const gnNums = Number(currentMaterialLot?.gnNums ?? 0) || 0
  const wgKey = getZmKeyByNums(wgNums)
  const gnKey = getZmKeyByNums(gnNums)

  tabs.length = 0
  tabs.push({ label: '外观', key: 'wg', value: wgNums, wgKey, types: ['外观检验', '感官指标'] })
  // 功能页含「包装防护」。后台详情若只读 finishedOp 且模板缺该项，会看不到；
  // 详情页需合并巡检 itemArray，见 mesLotDayLine/detail.vue mergeInspectionItemsIntoStand。
  tabs.push({ label: '功能', key: 'gn', value: gnNums, gnKey, types: ['功能检验', '包装防护'] })

  for (const level_ of levelOptions) {
    const wgArr = aqlArray.filter(i => Number(i.step) === Number(level_.value))
    if (wgArr && wgArr[0]) {
      level_.wgAcNums = wgArr[0][wgKey]
    }
    const gnArr = aqlArray.filter(i => Number(i.step) === Number(level_.value))
    if (gnArr && gnArr[0]) {
      level_.gnAcNums = gnArr[0][gnKey]
    }
  }

  applyDropTestRemarkDefault()
}
const initData = async (lotNo: string) => {
  const lotRes: ApiResult<MesLot> = await http.get(`/production/mesLotActual/getByLotNo/${lotNo}`)
  if (lotRes.code === 200 && lotRes.data) {
    Object.assign(currentMesLot, lotRes.data)
    bcpList.length = 0
    if (currentMesLot.bcpArray) {
      bcpList.push(...JSON.parse(currentMesLot.bcpArray))
    }
  }
}
const init = async (id: number) => {
  if (id) {
    loading.loading('加载中...')
    try {
      const res: ApiResult<CpInspection> = await http.get(`/qc/cpInspection/${id}`)
      if (res.code === 200 && res.data) {
        const data = res.data
        if (data) {
          form.id = data.id
          form.lotNo = data.lotNo || ''
          form.lotCode = data.lotCode || ''
          form.opNo = data.opNo || ''
          form.remark = data.remark || ''
          form.dayId = data.dayId
          currentDayId.value = data.dayId

          await loadDayLine(data.dayId)
          await initData(form.lotNo)
          suppressOpNoLoad.value = true
          await confirmLot(form)
          // 顺序不要动
          if (data.itemArray) {
            itemArray.length = 0
            itemArray.push(...JSON.parse(data?.itemArray))
            rebuildQbArray()
          }
          suppressOpNoLoad.value = false
          if (!data.itemArray && form.opNo)
            await loadItemArrayByOpNo()
          applyDropTestRemarkDefault()

          let savedJhlGroups: any[] | undefined
          if (data.jhlArray) {
            let parsed = JSON.parse(data.jhlArray)
            if (parsed.some((row: any) => ['gw', 'bw', 'nw', 'v'].includes(row.value)))
              parsed = migrateLegacyJhlData(parsed, data.bcpCode)
            savedJhlGroups = parsed
          }
          initJhlGroupFromDayLineBcpArray(savedJhlGroups)

          if (data.qbArray && itemArray.some(item => item.label === '启泵测试')) {
            qbArray.length = 0
            qbArray.push(...JSON.parse(data?.qbArray))
          }
        }
      }
    }
    finally {
      loading.close()
    }
  }
}
const initItem = async (dayId: number) => {
  if (dayId) {
    currentDayId.value = dayId
    loading.loading('加载中...')
    const res: ApiResult<MesLotDayLine> = await http.get(`/production/mesLotDayLine/${dayId}`)
    if (res.code === 200 && res.data) {
      const data = res.data
      Object.assign(currentDayLine, data)
      form.lotNo = data.lotNo
      form.lotCode = data.lotCode

      await initData(data.lotNo)
      await confirmLot(data)
      initJhlGroupFromDayLineBcpArray()
      tryAutoSelectOpNo()
    }
    loading.close()
  }
}
const submit = async () => {
  const formRes = await formRef.value?.validate()
  if (formRes.valid) {
    btnLoading.value = true
    try {
      const params: CpInspection = {
        id: form.id,
        lotNo: form.lotNo,
        lotCode: form.lotCode,
        opNo: form.opNo,
        bcpCode: jhlGroup[0]?.md003 || '',
        remark: form.remark,
        wgConclusion: form.wgConclusion,
        gnConclusion: form.gnConclusion,
      }

      params.itemArray = JSON.stringify(itemArray)
      if (hasQbTest.value)
        params.qbArray = JSON.stringify(qbArray)
      params.jhlArray = JSON.stringify(jhlGroup)

      const res: ApiResult<any> = form.id
        ? await http.put('/qc/cpInspection', params)
        : await http.post('/qc/cpInspection', { ...params, dayId: currentDayId.value })

      if (res.code === 200) {
        toast.success({
          msg: form.id ? '修改成功' : '新增成功',
          closed() {
            uni.navigateBack().then(() => {
              uni.$emit('refreshMesLotInspection')
              uni.$emit('refreshMesLot')
            })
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
}

let eventChannel: UniApp.EventChannel | null = null

onLoad(() => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)
  eventChannel?.on('initItem', initItem)
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel?.off('initItem', initItem)
  eventChannel = null
})
</script>

<template>
  <view class="page-wraper">
    <wd-select-picker
      v-model="form.opNo"
      v-model:visible="showOpNoPicker"
      type="radio"
      :columns="opNoOptions"
    />
    <wd-form ref="formRef" :model="form" :schema="schema" :title-width="110">
      <wd-form-item title="生产批" prop="lotNo">
        {{ form.lotNo }}
      </wd-form-item>
      <wd-form-item
        title="物料批"
        prop="lotCode"
      >
        {{ form.lotCode }}
      </wd-form-item>
      <wd-form-item
        title="工序"
        prop="opNo"
        is-link
        :value="getOptionsLabel(opNoOptions, form.opNo)"
        @click="showOpNoPicker = true"
      />
    </wd-form>

    <wd-tabs v-model="currentTab">
      <block v-for="tab in tabs" :key="tab.label">
        <wd-tab :title="`${tab.label}(${tab.value})`">
          <wd-divider>质量限</wd-divider>
          <view v-if="levelOptions.length" class="aql-grid">
            <view class="aql-grid__row aql-grid__row--head">
              <view class="aql-grid__cell aql-grid__cell--left" />
              <view v-for="item in levelOptions" :key="`level_h_${item.label}`" class="aql-grid__cell">
                {{ item.label === '0' ? '零缺陷 (0)' : item.label === 'A' ? '严重缺陷 (A)' : item.label === 'B' ? '主要缺陷 (B)' : item.label === 'C' ? '轻微缺陷 (C)' : item.label }}
              </view>
            </view>
            <view class="aql-grid__row">
              <view class="aql-grid__cell aql-grid__cell--left">
                缺陷等级
              </view>
              <view v-for="item in levelOptions" :key="`level_v_${item.label}`" class="aql-grid__cell">
                {{ item.value ?? '-' }}
              </view>
            </view>
            <view class="aql-grid__row">
              <view class="aql-grid__cell aql-grid__cell--left">
                AC
              </view>
              <view v-for="item in levelOptions" :key="`level_v_${item.label}`" class="aql-grid__cell">
                {{ item[`${tab.key}AcNums`] ?? '-' }}
              </view>
            </view>
          </view>

          <wd-divider>检验项目</wd-divider>

          <wd-table :data="itemArray.filter(i => tab.types.includes(i.type))">
            <wd-table-column prop="" label="" fixed align="center" :width="50">
              <template #value="{ row }">
                <wd-icon name="minus-circle" color="var(--wot-error-main)" @click="removeItem(row, tab.key)" />
              </template>
            </wd-table-column>
            <wd-table-column prop="type" label="检验类别" fixed align="center" :width="100" />
            <wd-table-column prop="label" label="检验项目" align="center" :width="180" />
            <wd-table-column prop="standard" label="检验标准" align="center" :width="320" />
            <wd-table-column prop="defectLevel" label="缺陷等级" align="center" :width="100" />
            <wd-table-column prop="" label="AQL值" align="center" :width="80">
              <template #value="{ row }">
                {{ levelText(row.defectLevel) }}
              </template>
            </wd-table-column>
            <wd-table-column prop="defectNums" label="次品数量" align="center" :width="120">
              <template #value="{ row }">
                <wd-input v-model="row.defectNums" type="number" @input="computeRow(row, tab.key)" />
              </template>
            </wd-table-column>
            <wd-table-column prop="" label="结论" align="center" :width="120">
              <template #value="{ row }">
                <text v-if="conclusionFlag(row, tab.key)" class="result-text result-text--pass">
                  合格
                </text>
                <text v-else class="result-text result-text--fail">
                  不合格
                </text>
              </template>
            </wd-table-column>
          </wd-table>

          <view class="conclusion-panel">
            <text class="conclusion-panel__label">
              当前页结论：
            </text>
            <text
              class="conclusion-panel__value"
              :class="form[`${tab.key}Conclusion`] === '合格' ? 'conclusion-panel__value--pass' : form[`${tab.key}Conclusion`] === '不合格' ? 'conclusion-panel__value--fail' : ''"
            >
              {{ form[`${tab.key}Conclusion`] }}
            </text>
          </view>

          <view v-if="tab.key === 'gn' && hasDropTest" class="drop-test-panel">
            <text class="drop-test-panel__label">
              单品跌落测试
            </text>
            <wd-input v-model="form.remark" />
          </view>
        </wd-tab>
      </block>
      <wd-tab key="jhl" title="净含量">
        净含量采集类型：{{ getOptionsLabel(gzlTypeOptions, currentMaterialLot.gzlType) || '-' }}
        <view
          v-for="(groupItem, gIndex) in jhlGroup"
          :key="gIndex"
          class="jhl-group-block"
        >
          <view class="jhl-group-header">
            <view class="jhl-bcp-row">
              <text class="jhl-bcp-label">
                半成品物料批
              </text>
              <text class="jhl-bcp-value">
                {{ groupItem.lotCode || '-' }}
              </text>
            </view>
          </view>
          <view class="jhl-info-row">
            <text class="jhl-info-item">
              半成品：{{ getJhlGroupBcpLabel(groupItem) }}
            </text>
            <text class="jhl-info-item">
              比重：{{ groupItem.gravity ?? '-' }}
            </text>
            <text class="jhl-info-item">
              上限：{{ groupItem.upperLimit ?? '-' }}
            </text>
            <text class="jhl-info-item">
              下限：{{ groupItem.lowerLimit ?? '-' }}
            </text>
          </view>

          <!-- 只填净重 -->
          <wd-table v-if="currentMaterialLot.gzlType === '0'" :data="groupItem.jhlArray.filter(i => ['nw', 'v'].includes(i.value))">
            <wd-table-column
              prop="label"
              label="项目"
              align="center"
              :width="100"
            />
            <wd-table-column
              v-for="i in currentMaterialLot.gzlCount"
              :key="`g_${gIndex}_c_${i}`"
              :prop="`c_${i}`"
              :label="`${i}`"
              align="center"
              :width="120"
            >
              <template #value="{ row }">
                <wd-input
                  v-if="['nw'].includes(row.value)"
                  v-model="row[`c_${i}`]"
                  type="number"
                  size="mini"
                  @input="handleGzlInput(groupItem, row, i)"
                />
                <text v-else>
                  {{ row[`c_${i}`] }}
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
          <!-- 净重+瓶重(毛重系统计算) -->
          <wd-table v-if="currentMaterialLot.gzlType === '1'" :data="groupItem.jhlArray">
            <wd-table-column
              prop="label"
              label="项目"
              align="center"
              :width="100"
            />
            <wd-table-column
              v-for="i in currentMaterialLot.gzlCount"
              :key="`g_${gIndex}_c_${i}`"
              :prop="`c_${i}`"
              :label="`${i}`"
              align="center"
              :width="120"
            >
              <template #value="{ row }">
                <wd-input
                  v-if="['bw', 'nw'].includes(row.value)"
                  v-model="row[`c_${i}`]"
                  type="number"
                  size="mini"
                  @input="handleGzlInput(groupItem, row, i)"
                />
                <text v-else>
                  {{ row[`c_${i}`] }}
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
          <!-- 瓶重+毛重(净重系统计算) -->
          <wd-table v-if="currentMaterialLot.gzlType === '2'" :data="groupItem.jhlArray">
            <wd-table-column
              prop="label"
              label="项目"
              align="center"
              :width="100"
            />
            <wd-table-column
              v-for="i in currentMaterialLot.gzlCount"
              :key="`g_${gIndex}_c_${i}`"
              :prop="`c_${i}`"
              :label="`${i}`"
              align="center"
              :width="120"
            >
              <template #value="{ row }">
                <wd-input
                  v-if="['gw', 'bw'].includes(row.value)"
                  v-model="row[`c_${i}`]"
                  type="number"
                  size="mini"
                  @input="handleGzlInput(groupItem, row, i)"
                />
                <text v-else>
                  {{ row[`c_${i}`] }}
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
        </view>
      </wd-tab>
      <wd-tab v-if="hasQbTest" key="inspection" title="启泵测试">
        <wd-table :data="qbArray">
          <wd-table-column
            v-for="i in currentMaterialLot.qbCount"
            :key="`c_${i}`"
            :prop="`c_${i}`"
            :label="`${i}`"
            align="center"
            :width="120"
          >
            <template #value="{ row }">
              <wd-input
                v-model="row[`c_${i}`]"
                type="number"
                size="mini"
              />
            </template>
          </wd-table-column>
        </wd-table>
      </wd-tab>
    </wd-tabs>

    <view class="bottom-btn">
      <wd-button block :loading="btnLoading" @click="submit">
        提交
      </wd-button>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.aql-grid {
  border: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
  border-radius: 8rpx;
  overflow: hidden;
  margin-bottom: 16rpx;
  background: var(--wot-bg-color, #ffffff);
}

.aql-grid__row {
  display: flex;
}

.aql-grid__row + .aql-grid__row {
  border-top: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
}

.aql-grid__row--head {
  background: var(--wot-fill-color-light, #f5f7fa);
}

.aql-grid__cell {
  flex: 1;
  min-height: 72rpx;
  padding: 10rpx 8rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  font-size: 24rpx;
  line-height: 1.4;
  color: var(--wot-text-title, #303133);
  background: var(--wot-bg-color, #ffffff);
  border-right: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
}

.aql-grid__cell:last-child {
  border-right: none;
}

.aql-grid__cell--left {
  font-weight: 600;
  color: var(--wot-text-title, #303133);
  background: var(--wot-bg-color-page, #f7f8fa);
}

.result-text {
  font-weight: 600;
}

.result-text--pass {
  color: var(--wot-color-success, #67c23a);
}

.result-text--fail {
  color: var(--wot-color-danger, #f56c6c);
}

.conclusion-panel {
  margin: 16rpx 0 8rpx;
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: var(--wot-fill-color-light, #f5f7fa);
  display: flex;
  align-items: center;
  border: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
}

.conclusion-panel__label {
  font-size: 26rpx;
  color: var(--wot-text-secondary, #606266);
}

.conclusion-panel__value {
  margin-left: 12rpx;
  font-size: 30rpx;
  font-weight: 700;
  color: var(--wot-text-title, #303133);
}

.conclusion-panel__value--pass {
  color: var(--wot-color-success, #67c23a);
}

.conclusion-panel__value--fail {
  color: var(--wot-color-danger, #f56c6c);
}

.drop-test-panel {
  margin: 16rpx 0 8rpx;
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: var(--wot-fill-color-light, #f5f7fa);
  border: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
}

.drop-test-panel__label {
  display: block;
  margin-bottom: 12rpx;
  font-size: 26rpx;
  color: var(--wot-text-secondary, #606266);
}

.jhl-info-row {
  display: flex;
  flex-wrap: wrap;
  gap: 24rpx;
  padding: 16rpx 20rpx;
  margin: 12rpx 0 16rpx;
  border-radius: 12rpx;
  background: var(--wot-fill-color-light, #f5f7fa);
  border: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
}

.jhl-info-item {
  color: var(--wot-text-title, #303133);
  font-size: 26rpx;
  line-height: 1.6;
  font-weight: 500;
}

.jhl-group-toolbar {
  margin: 12rpx 0 16rpx;
}

.jhl-group-block {
  margin-bottom: 24rpx;
  padding: 16rpx;
  border-radius: 12rpx;
  background: var(--wot-fill-color-light, #f8faff);
  border: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
}

.jhl-group-header {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-bottom: 16rpx;
}

.jhl-bcp-row {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 12rpx 16rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-color-page, #f7f8fa);
  border: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
}

.jhl-bcp-label {
  flex-shrink: 0;
  width: 180rpx;
  color: var(--wot-text-title, #303133);
  font-size: 26rpx;
  font-weight: 500;
  white-space: nowrap;
}

.jhl-bcp-picker {
  flex: 1;
  color: var(--wot-text-title, #303133);
  font-size: 26rpx;
}

.jhl-bcp-value {
  flex: 1;
  color: var(--wot-text-title, #303133);
  font-size: 26rpx;
  font-weight: 600;
  word-break: break-all;
}
</style>
