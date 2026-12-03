<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { SysHrUser } from '@/types/hr/sysHrUser'
import type { MesLot } from '@/types/production/mesLot'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { MesLotOpLog } from '@/types/production/mesLotOpLog'
import type { FaceRecognizedUser } from '@/types/face/faceStatus'
import type { MesDayLineUser, MesDayLineUserGroup } from '@/types/production/mesDayLineUser'
import { parseMesDayLineUserJson } from '@/types/production/mesDayLineUser'
import type { MesUserHours } from '@/types/production/mesUserHours'
import type { MesLotDayLineJsonType } from '@/utils/mesLotDayLineJson'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { recognizeFaces } from '@/api/face'
import { listDayLineUser } from '@/api/production/dayLineUser'
import { addLotOpLog, listLotOpLog } from '@/api/production/lotOpLog'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { isH5PrintSupported, printSemiFinishedLabel } from '@/utils/h5Print'
import { useAuthStore } from '@/store/authStore'
import { add, divide } from '@/utils/number'
import { resolveDayLineId } from '@/utils/mesLotDayLineContext'
import { resolvePageQueryParam } from '@/utils/pageContext'
import http from '@/utils/request'
import { scanCode } from '@/utils/scanCode'
import { getOptionsLabel } from '@/utils/tools'

type ShortcutKey =
  | 'materialLog'
  | 'nums'
  | 'productionLog'
  | 'print'
  | 'makeUp'
  | 'equipment'
  | 'material'
  | 'inspection'
  | 'sample'
  | 'lot'
  | 'open'
  | 'first'
  | 'close'
  | 'clean'
  | 'exception'

interface ShortcutItem {
  key: ShortcutKey
  label: string
  icon: string
  color: string
  disabled?: boolean
}

definePage({
  name: 'mesLotDayLineHoursOp',
  style: {
    navigationBarTitleText: '上下工',
  },
})

interface UserOption extends Options {
  nickName?: string
  /** 继续补充人员时的工段 */
  section?: string
}

const HOURS_DEPT_ID = 593

/** 操作类型：enter进站 open开线 pause暂停 resume继续 exit出站 clean清线 close结单 */
const OP_TYPE_ENTER = 'enter'
const OP_TYPE_OPEN = 'open'
const OP_TYPE_PAUSE = 'pause'
const OP_TYPE_RESUME = 'resume'
const OP_TYPE_EXIT = 'exit'
const OP_TYPE_CLEAN = 'clean'
const OP_TYPE_CLOSE = 'close'

const OP_TYPE_OPTIONS = [
  { value: OP_TYPE_ENTER, label: '进站' },
  { value: OP_TYPE_OPEN, label: '开线' },
  { value: OP_TYPE_PAUSE, label: '暂停' },
  { value: OP_TYPE_RESUME, label: '继续' },
  { value: OP_TYPE_EXIT, label: '出站' },
  { value: OP_TYPE_CLEAN, label: '清线' },
  { value: OP_TYPE_CLOSE, label: '结单' },
]

/** 操作顺序规则说明（展示在页面上） */
const OP_ORDER_RULES = [
  '固定顺序：进站 → 开线 → 暂停/继续（可反复） → 出站 → 清线 → 结单；除暂停/继续外均为一次性。',
  '语义：进站(停) → 开线(动) → 暂停(停) → 继续(动) → 出站(停) → 清线(结束) → 结单(仅标记)。',
  '进站可带入全组或只带个别人，记备线无效工时。开线收口备线并开始有效工时，也可再带入当时才到的人，直接记有效工时。暂停按选中人员下工，继续重新上工。出站默认全选未下线人员下工，反选留下的人做清线（无效工时）。清线结束并记下这段无效工时，流程结束。',
  '结单只做标记，不改工时。',
]

/** 暂停原因字典（就餐→休息工时；其余→无效工时；备线/清线由进站、出站自动带入） */
const REASON_TYPE_OPTIONS = [
  { value: '0', label: '设备原因' },
  { value: '1', label: '人员就餐暂停' },
  { value: '2', label: '工单异常调整暂停' },
  { value: '3', label: '产线计划调整' },
  { value: '4', label: 'sop与标样不符暂停' },
  { value: '5', label: '物料异常-物料不齐套' },
  { value: '6', label: '物料异常-质量异常' },
  { value: '7', label: '物料异常-物料超损耗' },
  { value: '8', label: '交接班暂停' },
  { value: '9', label: '备线' },
  { value: '10', label: '清线' },
  { value: '11', label: '清洁/消毒' },
]

/** 人员就餐暂停：归休息工时，不再计入无效 */
const REASON_MEAL = '1'
/** 进站自动带入：备线 */
const REASON_PREP = '9'
/** 出站自动带入：清线 */
const REASON_CLEAN = '10'
/** 清洁/消毒：不再作为手动暂停原因，历史记录仍按原值展示 */
const REASON_SANITIZE = '11'

/** 手动暂停可选原因（备线/清线自动带入，清洁/消毒已下线） */
const pauseReasonOptions = REASON_TYPE_OPTIONS.filter(
  i => i.value !== REASON_PREP && i.value !== REASON_CLEAN && i.value !== REASON_SANITIZE,
)

/** 无效类型（排除就餐）与暂停原因共用字典 */
const invalidTypeOptions = REASON_TYPE_OPTIONS.filter(i => i.value !== REASON_MEAL)

/** 休息类型：仅人员就餐暂停 */
const restTypeOptions = REASON_TYPE_OPTIONS.filter(i => i.value === REASON_MEAL)

/** 工段：label 中文，value 拼音首字母大写 */
const sectionOptions: Options[] = [
  { label: '包装', value: 'BZ' },
  { label: '灌装', value: 'GZ' },
  { label: '称量', value: 'CL' },
  { label: '配制', value: 'PZ' },
  { label: '预处理', value: 'YCL' },
]

/** 原因类型展示色（只读标识） */
const INVALID_TYPE_COLOR: Record<string, string> = {
  0: '#dc2626', // 设备原因
  1: '#0d9488', // 人员就餐暂停（休息）
  2: '#ea580c', // 工单异常调整暂停
  3: '#d97706', // 物料异常暂停
  9: '#2563eb', // 备线
  10: '#ca8a04', // 清线
  11: '#7c3aed', // 清洁/消毒
}

/** type：0有效 1无效 2休息 */
const TYPE_VALID = '0'
const TYPE_INVALID = '1'
const TYPE_REST = '2'

const toast = useGlobalToast()
const authStore = useAuthStore()
const printLoading = ref(false)
const currentTab = ref(0)
/** 操作顺序规则默认收起，点开再看 */
const opRuleOpen = ref(false)
/** 人员页签展示底部保存 */
const isHoursTab = computed(() => currentTab.value === 1)
/** 扫脸上工默认记为有效工时 */
const currentType = computed(() => TYPE_VALID)
const btnLoading = ref(false)
const opBtnLoading = ref(false)
const lotDayId = ref<number>()
const processContext = reactive<MesLotDayLine>({})
/** 工时/操作记录维度：生产批号 */
const lotNo = computed(() => String(processContext.lotNo || '').trim())
const hoursList = reactive<MesUserHours[]>([])
const logList = ref<MesLotOpLog[]>([])
const userOptions = ref<UserOption[]>([])
const showUserPicker = ref(false)
const showTimePicker = ref(false)
const showGroupPicker = ref(false)
const showEnterSectionPicker = ref(false)
const showSectionPicker = ref(false)
const showInvalidTypePicker = ref(false)
const showRestTypePicker = ref(false)
const activeIndex = ref(0)
const timeField = ref<'startTime' | 'endTime'>('startTime')
const timePickerValue = ref<number>(Date.now())
const userPickerValue = ref('')
/** 进站多选分组 */
const groupPickerValue = ref<string[]>([])
const enterSectionPickerValue = ref('')
const sectionPickerValue = ref('')
const invalidTypePickerValue = ref('')
const restTypePickerValue = ref('')
const scanning = ref(false)
/** 进站可选分组（来自每日产线人员名单，不落库） */
const enterGroupOptions = ref<Options[]>([])
/** 进站可选分组对应的工段（来自每日名单 group.section） */
const enterGroupSectionMap = ref<Record<string, string>>({})
/** 进站分组 -> 人员（来自每日名单） */
const enterGroupPersonMap = ref<Record<string, UserOption[]>>({})
/** 已选分组（多选，顺序即 tab 顺序） */
const selectedEnterGroups = ref<string[]>([])
/** 各组已选人员工号，默认全选 */
const selectedEnterUserCodes = ref<Record<string, string[]>>({})
/** 进站分组 tab 下标 */
const enterGroupTabIndex = ref(0)
/** 当前编辑工段的分组（tab 内改工段） */
const enterSectionEditGroup = ref('')
const enterGroupLoading = ref(false)
/** 暂停：当前未下工人员选中工号 */
const selectedOpUserCodes = ref<string[]>([])
/** 继续：扫脸/扫码/手动补充的人员（合并进可选项） */
const extraResumePersons = ref<UserOption[]>([])
/** 继续补充：工段选择弹层 */
const showResumeSectionPicker = ref(false)
const resumeSectionPickerValue = ref('')
/** 工号选择用途：工时行 / 继续补充 / 人员页签新增 */
const userPickerTarget = ref<'hours' | 'resume' | 'personAdd'>('hours')
/** 人员页签新增时待写入的工时类型 */
const pendingPersonAddType = ref(TYPE_VALID)

/** 无效工时批量添加 */
const showBatchInvalidPopup = ref(false)
const showBatchInvalidTypePicker = ref(false)
const showBatchStartPicker = ref(false)
const showBatchEndPicker = ref(false)
const showBatchGroupPicker = ref(false)
const showBatchUserPicker = ref(false)
const batchInvalidLoading = ref(false)
const batchInvalidType = ref('')
const batchStartTime = ref('')
const batchEndTime = ref('')
const batchStartPickerValue = ref<number>(Date.now())
const batchEndPickerValue = ref<number>(Date.now())
const batchGroupName = ref('')
const batchUserCodes = ref<string[]>([])
/** 分组 -> 该组人员 */
const batchGroupPersonMap = ref<Record<string, UserOption[]>>({})
const batchGroupOptions = ref<Options[]>([])

const opForm = reactive<MesLotOpLog>({
  lotNo: undefined,
  opType: '',
  reasonType: '',
  groupName: '',
  section: '',
  nickNames: undefined,
  remark: '',
})

const SAILINGS_LABEL: Record<string, string> = {
  0: '白班',
  1: '夜班',
}

const FACTORY_LABEL: Record<string, string> = {
  COMPANY_YN: '宜侬',
  COMPANY_YC: '瀛彩',
}

const MB005_LABEL: Record<string, string> = {
  101: '成品',
  102: '裸装品',
  103: '半成品',
  104: '包材',
  105: '原料',
}

const contextDisplay = computed(() => ({
  lineNo: processContext.lineNo || '-',
  lotNo: processContext.lotNo || '-',
  lotCode: processContext.lotCode || '-',
  itemCode: processContext.itemCode || processContext.productNo || '-',
  itemName: processContext.itemName || processContext.productName || '-',
}))

/** 品名下方小字：工厂 / 客户 / 品类 / 班次 / 报工日期 / 规格 */
const contextTip = computed(() => {
  const parts: string[] = []
  const factory = FACTORY_LABEL[String(processContext.factory ?? '').trim()]
    || String(processContext.factory || '').trim()
  const customer = String(processContext.customerName || '').trim()
  const category = MB005_LABEL[String(processContext.mb005 ?? '').trim()]
    || String(processContext.mb005 || '').trim()
  const sailings = SAILINGS_LABEL[String(processContext.sailings ?? '').trim()]
    || String(processContext.sailings ?? '').trim()
  const workDate = String(processContext.workDate || '').trim()
  const spec = String(processContext.spec || processContext.netContent || '').trim()
  if (factory)
    parts.push(factory)
  if (customer)
    parts.push(customer)
  if (category)
    parts.push(category)
  if (sailings)
    parts.push(sailings)
  if (workDate)
    parts.push(workDate)
  if (spec)
    parts.push(`规格 ${spec}`)
  return parts.join(' · ') || '暂无更多说明'
})

const formatDateTime = (value?: string, emptyText = '请选择') => {
  if (!value)
    return emptyText
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : value
}

const toPickerMs = (value?: string) => {
  if (!value)
    return Date.now()
  const date = dayjs(value)
  return date.isValid() ? date.valueOf() : Date.now()
}

const formatPickerDatetime = (value: string | number) => {
  if (typeof value === 'number')
    return dayjs(value).format('YYYY-MM-DD HH:mm:ss')
  const str = String(value || '').trim()
  if (/^\d+$/.test(str)) {
    const num = Number(str)
    const ms = str.length <= 10 ? num * 1000 : num
    return dayjs(ms).format('YYYY-MM-DD HH:mm:ss')
  }
  const date = dayjs(str)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : ''
}

const hoursMinutes = (row: MesUserHours) => {
  const start = row.startTime ? dayjs(row.startTime) : null
  const end = row.endTime ? dayjs(row.endTime) : null
  if (!start?.isValid() || !end?.isValid() || !end.isAfter(start))
    return null
  return divide(end.valueOf() - start.valueOf(), 60000)
}

const hoursText = (row: MesUserHours) => {
  const minutes = hoursMinutes(row)
  if (minutes == null)
    return '-'
  return divide(minutes, 60).round(2).toFixed(2)
}

interface PersonHoursGroup {
  userCode: string
  nickName: string
  rows: MesUserHours[]
  totalText: string
}

const normalizeType = (val?: string) => {
  const t = String(val ?? TYPE_VALID)
  if (t === TYPE_INVALID)
    return TYPE_INVALID
  if (t === TYPE_REST)
    return TYPE_REST
  return TYPE_VALID
}

const resolveRowType = (row: Pick<MesUserHours, 'type' | 'invalidType'>) => {
  return normalizeType(row.type)
}

const isValidTypeRow = (row: MesUserHours) => resolveRowType(row) === TYPE_VALID
const isInvalidTypeRow = (row: MesUserHours) => resolveRowType(row) === TYPE_INVALID
const isRestTypeRow = (row: MesUserHours) => resolveRowType(row) === TYPE_REST
/** 无效/休息：展示暂停原因列，不展示工段 */
const isNonValidTypeRow = (row: MesUserHours) => !isValidTypeRow(row)

const validHoursList = computed(() => hoursList.filter(isValidTypeRow))
const invalidHoursList = computed(() => hoursList.filter(isInvalidTypeRow))
const restHoursList = computed(() => hoursList.filter(isRestTypeRow))

/** 按人员合并全部工时（有效+无效+休息），段内从早到晚；合计仅统计有效 */
const personHoursView = computed<PersonHoursGroup[]>(() => {
  const map = new Map<string, MesUserHours[]>()
  for (const row of hoursList) {
    const code = String(row.userCode || '').trim()
    if (!code)
      continue
    const list = map.get(code)
    if (list)
      list.push(row)
    else
      map.set(code, [row])
  }
  const groups: PersonHoursGroup[] = []
  for (const [userCode, rows] of map) {
    const sorted = [...rows].sort((a, b) => {
      const ta = a.startTime && dayjs(a.startTime).isValid()
        ? dayjs(a.startTime).valueOf()
        : Number.MAX_SAFE_INTEGER
      const tb = b.startTime && dayjs(b.startTime).isValid()
        ? dayjs(b.startTime).valueOf()
        : Number.MAX_SAFE_INTEGER
      return ta - tb
    })
    let totalMinutes = add(0, 0)
    let hasValid = false
    for (const row of sorted) {
      if (!isValidTypeRow(row))
        continue
      const m = hoursMinutes(row)
      if (m == null)
        continue
      hasValid = true
      totalMinutes = add(totalMinutes, m)
    }
    groups.push({
      userCode,
      nickName: sorted.find(r => r.nickName)?.nickName || '',
      rows: sorted,
      totalText: hasValid ? divide(totalMinutes, 60).round(2).toFixed(2) : '-',
    })
  }
  return groups
})

const hoursTypeLabel = (row: MesUserHours) => {
  const t = resolveRowType(row)
  if (t === TYPE_INVALID)
    return '无效'
  if (t === TYPE_REST)
    return '休息'
  return '有效'
}

/** 人员页签类型只读色：有效绿 / 休息青 / 无效红 */
const hoursTypeClass = (row: MesUserHours) => {
  const t = resolveRowType(row)
  if (t === TYPE_INVALID)
    return 'type-invalid'
  if (t === TYPE_REST)
    return 'type-rest'
  return 'type-valid'
}

const invalidTypeColor = (val?: string) => {
  const key = String(val ?? '').trim()
  return INVALID_TYPE_COLOR[key] || '#606266'
}

const opTypeLabel = (val?: string) => {
  const key = String(val ?? '')
  return OP_TYPE_OPTIONS.find(i => i.value === key)?.label || (val || '-')
}

/** 操作记录是否展示暂停原因（进站备线 / 暂停 / 出站清线） */
const showReasonInLog = (opType?: string) => {
  const t = String(opType ?? '')
  return t === OP_TYPE_ENTER || t === OP_TYPE_PAUSE || t === OP_TYPE_EXIT
}

/** 操作记录按时间正序（早→晚） */
const sortedLogList = computed(() => {
  const list = [...(logList.value || [])]
  return list.sort((a, b) => {
    const ta = a.createTime && dayjs(a.createTime).isValid()
      ? dayjs(a.createTime).valueOf()
      : 0
    const tb = b.createTime && dayjs(b.createTime).isValid()
      ? dayjs(b.createTime).valueOf()
      : 0
    if (ta !== tb)
      return ta - tb
    return Number(a.id || 0) - Number(b.id || 0)
  })
})

/** 最近一条操作 */
const lastHourOpLog = computed(() => {
  const list = sortedLogList.value
  for (let i = list.length - 1; i >= 0; i--) {
    if (String(list[i]?.opType ?? ''))
      return list[i]
  }
  return null as MesLotOpLog | null
})

/** 最近一条操作类型 */
const lastOpType = computed(() => String(lastHourOpLog.value?.opType ?? ''))

/**
 * 进站(暂停备线)→开线(继续)→(暂停↔继续)*→出站(暂停)→清线(结束)→结单；
 * 除暂停/继续外一次性。
 */
const allowedOpTypes = computed(() => {
  const last = lastOpType.value
  if (!last)
    return [OP_TYPE_ENTER]
  if (last === OP_TYPE_ENTER)
    return [OP_TYPE_OPEN]
  if (last === OP_TYPE_OPEN)
    return [OP_TYPE_PAUSE, OP_TYPE_EXIT]
  if (last === OP_TYPE_PAUSE)
    return [OP_TYPE_PAUSE, OP_TYPE_RESUME, OP_TYPE_EXIT]
  if (last === OP_TYPE_RESUME)
    return [OP_TYPE_RESUME, OP_TYPE_PAUSE, OP_TYPE_EXIT]
  if (last === OP_TYPE_EXIT)
    return [OP_TYPE_CLEAN]
  if (last === OP_TYPE_CLEAN)
    return [OP_TYPE_CLOSE]
  if (last === OP_TYPE_CLOSE)
    return [] as string[]
  return [] as string[]
})

const isOpTypeAllowed = (value: string) => allowedOpTypes.value.includes(String(value))

const allowedOpHint = computed(() => {
  const allowed = allowedOpTypes.value
  if (!allowed.length)
    return '已结单，不可再添加操作'
  return `当前可操作：${allowed.map(v => opTypeLabel(v)).join('、')}`
})

const validateOpOrder = (opType: string): string | null => {
  const next = String(opType || '')
  if (!next)
    return '请选择操作类型'
  if (!isOpTypeAllowed(next)) {
    if (!lastOpType.value)
      return '首条记录只能是「进站」'
    if (lastOpType.value === OP_TYPE_CLOSE)
      return '已结单，不可再添加操作'
    return `上一条为「${opTypeLabel(lastOpType.value)}」，当前仅允许：${allowedOpTypes.value.map(v => opTypeLabel(v)).join('、')}`
  }
  return null
}

const reasonTypeLabel = (val?: string) => {
  if (val == null || val === '')
    return '-'
  return REASON_TYPE_OPTIONS.find(i => i.value === String(val))?.label || val
}

/** 进站/出站自动原因展示（按操作类型，不依赖表单残留值） */
const autoReasonLabel = computed(() => {
  if (opForm.opType === OP_TYPE_ENTER)
    return reasonTypeLabel(REASON_PREP)
  if (opForm.opType === OP_TYPE_EXIT)
    return reasonTypeLabel(REASON_CLEAN)
  return ''
})

const sectionLabel = (val?: string) => {
  if (val == null || val === '')
    return ''
  return getOptionsLabel(sectionOptions, String(val)) || val
}

const invalidTypeLabel = (val?: string) => {
  if (val == null || val === '')
    return ''
  return getOptionsLabel(REASON_TYPE_OPTIONS, String(val)) || val
}

const restTypeLabel = (val?: string) => {
  if (val == null || val === '')
    return ''
  return getOptionsLabel(restTypeOptions, String(val)) || invalidTypeLabel(val)
}

const batchInvalidTypeLabel = computed(() => invalidTypeLabel(batchInvalidType.value) || '')

const batchGroupLabel = computed(() => {
  const name = String(batchGroupName.value || '').trim()
  if (!name)
    return ''
  const opt = batchGroupOptions.value.find(i => String(i.value) === name)
  return opt?.label || name
})

/** 当前选中组别下的人员 */
const batchRosterOptions = computed<UserOption[]>(() => {
  const key = String(batchGroupName.value || '').trim()
  if (!key)
    return []
  return batchGroupPersonMap.value[key] || []
})

const batchUserLabel = computed(() => {
  const codes = batchUserCodes.value || []
  if (!codes.length)
    return ''
  if (codes.length <= 2) {
    return codes.map((code) => {
      const opt = batchRosterOptions.value.find(i => String(i.value) === String(code))
      return opt?.nickName || opt?.label || code
    }).join('、')
  }
  return `已选${codes.length}人`
})

const batchAllSelected = computed(() => {
  const all = batchRosterOptions.value
  if (!all.length)
    return false
  const selected = new Set((batchUserCodes.value || []).map(code => String(code)))
  return all.every(item => selected.has(String(item.value)))
})

const toggleBatchSelectAll = () => {
  if (!batchGroupName.value) {
    toast.show('请先选择组别')
    return
  }
  if (!batchRosterOptions.value.length) {
    toast.show('当前组别暂无人员')
    return
  }
  if (batchAllSelected.value) {
    batchUserCodes.value = []
    return
  }
  batchUserCodes.value = batchRosterOptions.value.map(item => String(item.value))
}

const openBatchGroupPicker = () => {
  if (batchInvalidLoading.value) {
    toast.show('名单加载中...')
    return
  }
  if (!batchGroupOptions.value.length) {
    toast.error('当前班次暂无可用组别')
    return
  }
  showBatchGroupPicker.value = true
}

const openBatchUserPicker = () => {
  if (batchInvalidLoading.value) {
    toast.show('名单加载中...')
    return
  }
  if (!batchGroupName.value) {
    toast.error('请先选择组别')
    return
  }
  if (!batchRosterOptions.value.length) {
    toast.error('当前组别暂无人员')
    return
  }
  showBatchUserPicker.value = true
}

watch(batchGroupName, (val, oldVal) => {
  if (String(val || '') === String(oldVal || ''))
    return
  // 切换组别后清空已选人员
  batchUserCodes.value = []
})

/** 解析名单中有人的分组 */
const parseRosterGroups = (userJson?: string): MesDayLineUserGroup[] => {
  if (!userJson)
    return []
  return parseMesDayLineUserJson(userJson).filter(group =>
    (group.array || []).some(p => String(p?.userCode || '').trim()),
  )
}

/** 解析名单中有人的分组名 */
const parseRosterGroupKeys = (userJson?: string): string[] => {
  return parseRosterGroups(userJson).map(g => g.label)
}

/** 从 userJson 各组 section 读取工段 */
const parseRosterGroupSectionMap = (userJson?: string): Record<string, string> => {
  const result: Record<string, string> = {}
  for (const group of parseRosterGroups(userJson)) {
    const section = String(group.section || '').trim()
    if (section)
      result[group.label] = section
  }
  return result
}

const enterGroupLabel = computed(() => {
  const keys = selectedEnterGroups.value || []
  if (!keys.length)
    return ''
  if (keys.length <= 2) {
    return keys.map((key) => {
      const opt = enterGroupOptions.value.find(i => String(i.value) === key)
      return opt?.label || key
    }).join('、')
  }
  return `已选${keys.length}组`
})

/** 进站当前 tab 对应分组（旧 tabs 排版用） */
const activeEnterGroup = computed(() => {
  const keys = selectedEnterGroups.value || []
  const idx = enterGroupTabIndex.value
  return keys[idx] || keys[0] || ''
})

const activeEnterSectionLabel = computed(() => {
  const key = activeEnterGroup.value
  if (!key)
    return ''
  return sectionLabel(enterGroupSectionMap.value[key] || '')
})

const activeEnterPersons = computed<UserOption[]>(() => {
  const key = activeEnterGroup.value
  if (!key)
    return []
  return enterGroupPersonMap.value[key] || []
})

const activeEnterSelectedCodes = computed(() => {
  const key = activeEnterGroup.value
  if (!key)
    return [] as string[]
  return selectedEnterUserCodes.value[key] || []
})

const activeEnterAllSelected = computed(() => {
  const all = activeEnterPersons.value
  if (!all.length)
    return false
  const selected = new Set(activeEnterSelectedCodes.value.map(c => String(c)))
  return all.every(p => selected.has(String(p.value)))
})

/** 进站新排版：已选分组人员扁平展示（去重） */
const allEnterPersons = computed<UserOption[]>(() => {
  const map = new Map<string, UserOption>()
  for (const key of selectedEnterGroups.value || []) {
    for (const p of enterGroupPersonMap.value[key] || []) {
      const code = String(p.value || '').trim()
      if (code && !map.has(code))
        map.set(code, p)
    }
  }
  return [...map.values()]
})

const allEnterSelectedCodes = computed(() => {
  const set = new Set<string>()
  for (const key of selectedEnterGroups.value || []) {
    for (const c of selectedEnterUserCodes.value[key] || []) {
      const code = String(c || '').trim()
      if (code)
        set.add(code)
    }
  }
  return [...set]
})

const allEnterAllSelected = computed(() => {
  const all = allEnterPersons.value
  if (!all.length)
    return false
  const selected = new Set(allEnterSelectedCodes.value)
  return all.every(p => selected.has(String(p.value)))
})

const enterGroupTabTitle = (key: string) => {
  const count = (enterGroupPersonMap.value[key] || []).length
  const selected = (selectedEnterUserCodes.value[key] || []).length
  const sec = sectionLabel(enterGroupSectionMap.value[key] || '')
  const base = sec ? `${key}-${sec}` : key
  return `${base}(${selected}/${count})`
}

/** 暂停/出站/继续可选人员。出站勾选的人下工，反选的人留下清线 */
const opPersonOptions = computed<UserOption[]>(() => {
  if (opForm.opType === OP_TYPE_PAUSE || opForm.opType === OP_TYPE_EXIT)
    return openPersonOptions.value
  if (opForm.opType === OP_TYPE_RESUME) {
    const map = new Map<string, UserOption>()
    for (const p of lastBatchPersonOptions.value) {
      const code = String(p.value || '').trim()
      if (code)
        map.set(code, p)
    }
    for (const p of extraResumePersons.value) {
      const code = String(p.value || '').trim()
      if (code && !map.has(code))
        map.set(code, p)
    }
    return [...map.values()]
  }
  return []
})

const resumeSectionLabel = computed(() => sectionLabel(opForm.section || '') || '')

/** 当前未下工人员 */
const openPersonOptions = computed<UserOption[]>(() => {
  const map = new Map<string, UserOption>()
  for (const row of hoursList) {
    if (!row.startTime || row.endTime)
      continue
    const code = String(row.userCode || '').trim()
    if (!code || map.has(code))
      continue
    map.set(code, {
      value: code,
      label: row.nickName || code,
      nickName: row.nickName || '',
    })
  }
  return [...map.values()]
})

/** 已在进站备线、开线时会收口的工号 */
const openUserCodeSet = computed(() => {
  const set = new Set<string>()
  for (const p of openPersonOptions.value) {
    const code = String(p.value || '').trim()
    if (code)
      set.add(code)
  }
  return set
})

/** 开线带入：已选分组里还没进站的人，直接开始有效工时 */
const openExtraPersons = computed<UserOption[]>(() => {
  return allEnterPersons.value.filter(p => !openUserCodeSet.value.has(String(p.value)))
})

const openExtraAllSelected = computed(() => {
  const all = openExtraPersons.value
  if (!all.length)
    return false
  const selected = new Set(allEnterSelectedCodes.value)
  return all.every(p => selected.has(String(p.value)))
})

/** 当前已下工、可继续的人员（含连续暂停分批下工后仍未上工者） */
const lastBatchPersonOptions = computed<UserOption[]>(() => {
  const openCodes = new Set<string>()
  for (const row of hoursList) {
    if (!row.startTime || row.endTime)
      continue
    const code = String(row.userCode || '').trim()
    if (code)
      openCodes.add(code)
  }
  const map = new Map<string, UserOption>()
  for (const row of hoursList) {
    if (!row.endTime)
      continue
    const code = String(row.userCode || '').trim()
    if (!code || openCodes.has(code) || map.has(code))
      continue
    map.set(code, {
      value: code,
      label: row.nickName || code,
      nickName: row.nickName || '',
    })
  }
  return [...map.values()]
})

/** 出站后仍在做清线的人员（无效工时未结束） */
const cleanStayPersonOptions = computed<UserOption[]>(() => {
  const map = new Map<string, UserOption>()
  for (const row of hoursList) {
    if (!row.startTime || row.endTime)
      continue
    if (String(row.invalidType || '').trim() !== REASON_CLEAN)
      continue
    const code = String(row.userCode || '').trim()
    if (!code || map.has(code))
      continue
    map.set(code, {
      value: code,
      label: row.nickName || code,
      nickName: row.nickName || '',
    })
  }
  return [...map.values()]
})

const opPersonAllSelected = computed(() => {
  const all = opPersonOptions.value
  if (!all.length)
    return false
  const selected = new Set((selectedOpUserCodes.value || []).map(c => String(c)))
  return all.every(p => selected.has(String(p.value)))
})

const applyEnterGroupsSelection = (keys: string[]) => {
  const nextKeys = (keys || []).map(k => String(k || '').trim()).filter(Boolean)
  selectedEnterGroups.value = nextKeys
  groupPickerValue.value = [...nextKeys]
  opForm.groupName = nextKeys.join(',')
  const nextSelected: Record<string, string[]> = { ...selectedEnterUserCodes.value }
  for (const key of nextKeys) {
    if (!nextSelected[key]) {
      nextSelected[key] = (enterGroupPersonMap.value[key] || []).map(p => String(p.value))
    }
  }
  for (const key of Object.keys(nextSelected)) {
    if (!nextKeys.includes(key))
      delete nextSelected[key]
  }
  selectedEnterUserCodes.value = nextSelected
  enterGroupTabIndex.value = 0
  if (nextKeys.length === 1) {
    opForm.section = enterGroupSectionMap.value[nextKeys[0]] || ''
  }
  else {
    opForm.section = ''
  }
}

/** 加载当前人（优先）保存的每日产线分组/人员/工段，供进站、开线带入工时 */
const loadEnterGroupOptions = async (autoSelectSingle = true) => {
  enterGroupOptions.value = []
  enterGroupSectionMap.value = {}
  enterGroupPersonMap.value = {}
  selectedEnterGroups.value = []
  selectedEnterUserCodes.value = {}
  enterGroupTabIndex.value = 0
  opForm.groupName = ''
  opForm.section = ''
  groupPickerValue.value = []
  const workDate = workDateText()
  const sailings = String(processContext.sailings ?? '').trim()
  if (!workDate || !sailings)
    return
  enterGroupLoading.value = true
  try {
    const res = await listDayLineUser({
      workDate,
      sailings,
      pageNum: 1,
      pageSize: 100,
    })
    const rows: MesDayLineUser[] = res?.rows || []
    const myCode = String(authStore.user?.userCode || '').trim()
    const mine = myCode
      ? rows.filter(row => String(row.userCode || '').trim() === myCode)
      : []
    const target = mine.length ? mine : rows
    const keySet = new Set<string>()
    const sectionMap: Record<string, string> = {}
    const personMap: Record<string, UserOption[]> = {}
    const options: Options[] = []
    for (const row of target) {
      const rowSections = parseRosterGroupSectionMap(row.userJson)
      const rowPersons = parseRosterGroupPersonMap(row.userJson)
      for (const key of parseRosterGroupKeys(row.userJson)) {
        if (!sectionMap[key] && rowSections[key])
          sectionMap[key] = rowSections[key]
        const persons = rowPersons[key] || []
        if (persons.length) {
          const list = personMap[key] || []
          const exist = new Set(list.map(i => String(i.value)))
          for (const person of persons) {
            if (exist.has(String(person.value)))
              continue
            exist.add(String(person.value))
            list.push(person)
          }
          if (list.length)
            personMap[key] = list
        }
        if (keySet.has(key))
          continue
        keySet.add(key)
        const secLabel = sectionLabel(rowSections[key] || sectionMap[key])
        options.push({
          label: secLabel ? `${key}-${secLabel}` : key,
          value: key,
        })
      }
    }
    // 按组号排序，与名单页一致
    options.sort((a, b) => {
      const na = Number(String(a.value).match(/^(\d+)/)?.[1] || Number.MAX_SAFE_INTEGER)
      const nb = Number(String(b.value).match(/^(\d+)/)?.[1] || Number.MAX_SAFE_INTEGER)
      return na - nb || String(a.value).localeCompare(String(b.value))
    })
    enterGroupSectionMap.value = sectionMap
    enterGroupPersonMap.value = personMap
    enterGroupOptions.value = options
    // 进站仅一组时默认选中；开线不默认勾，避免把没进站的人一并带上
    if (autoSelectSingle && options.length === 1)
      applyEnterGroupsSelection([String(options[0].value)])
  }
  finally {
    enterGroupLoading.value = false
  }
}

const resetOpPersonSelection = () => {
  selectedOpUserCodes.value = []
}

const initPausePersonSelection = () => {
  selectedOpUserCodes.value = openPersonOptions.value.map(p => String(p.value))
}

/** 出站默认全选未下线人员，反选的人留下清线 */
const initExitPersonSelection = () => {
  selectedOpUserCodes.value = openPersonOptions.value.map(p => String(p.value))
}

const initResumePersonSelection = () => {
  extraResumePersons.value = []
  opForm.section = ''
  resumeSectionPickerValue.value = ''
  selectedOpUserCodes.value = lastBatchPersonOptions.value.map(p => String(p.value))
}

const ensureResumeSection = () => {
  if (String(opForm.section || '').trim())
    return true
  toast.error('请先选择工段')
  return false
}

/** 继续：把人补进可选项并默认勾选 */
const addResumeExtraPerson = (userCode: string, nickName: string) => {
  const code = String(userCode || '').trim()
  if (!code)
    return false
  const name = String(nickName || '').trim() || code
  const inBatch = lastBatchPersonOptions.value.some(p => String(p.value) === code)
  const inExtra = extraResumePersons.value.some(p => String(p.value) === code)
  if (!inBatch && !inExtra) {
    extraResumePersons.value = [
      ...extraResumePersons.value,
      {
        value: code,
        label: name,
        nickName: name,
        section: String(opForm.section || '').trim(),
      },
    ]
  }
  if (!selectedOpUserCodes.value.includes(code))
    selectedOpUserCodes.value = [...selectedOpUserCodes.value, code]
  return true
}

const openResumeSectionPicker = () => {
  if (opForm.opType !== OP_TYPE_RESUME)
    return
  resumeSectionPickerValue.value = opForm.section || ''
  showResumeSectionPicker.value = true
}

const openResumeManualAdd = () => {
  if (opForm.opType !== OP_TYPE_RESUME)
    return
  if (!ensureResumeSection())
    return
  userPickerTarget.value = 'resume'
  userPickerValue.value = ''
  showUserPicker.value = true
}

/** 旧 tabs 排版：仅切换当前 tab 分组内人员 */
const toggleEnterPerson = (userCode: string) => {
  const key = activeEnterGroup.value
  if (!key)
    return
  const code = String(userCode || '').trim()
  if (!code)
    return
  const current = [...(selectedEnterUserCodes.value[key] || [])]
  const idx = current.indexOf(code)
  if (idx >= 0)
    current.splice(idx, 1)
  else
    current.push(code)
  selectedEnterUserCodes.value = {
    ...selectedEnterUserCodes.value,
    [key]: current,
  }
}

/** 旧 tabs 排版：当前 tab 分组全选/取消 */
const toggleEnterSelectAll = () => {
  const key = activeEnterGroup.value
  if (!key)
    return
  if (activeEnterAllSelected.value) {
    selectedEnterUserCodes.value = {
      ...selectedEnterUserCodes.value,
      [key]: [],
    }
    return
  }
  selectedEnterUserCodes.value = {
    ...selectedEnterUserCodes.value,
    [key]: (enterGroupPersonMap.value[key] || []).map(p => String(p.value)),
  }
}

const isEnterPersonSelected = (userCode: string) => {
  return activeEnterSelectedCodes.value.includes(String(userCode))
}

/** 新排版：扁平人员列表点选（按所属已选分组同步） */
const toggleAllEnterPerson = (userCode: string) => {
  const code = String(userCode || '').trim()
  if (!code)
    return
  const targetKeys = (selectedEnterGroups.value || []).filter(key =>
    (enterGroupPersonMap.value[key] || []).some(p => String(p.value) === code),
  )
  if (!targetKeys.length)
    return
  const next = { ...selectedEnterUserCodes.value }
  const currentlySelected = targetKeys.some(key => (next[key] || []).includes(code))
  for (const key of targetKeys) {
    const current = [...(next[key] || [])]
    const idx = current.indexOf(code)
    if (currentlySelected) {
      if (idx >= 0)
        current.splice(idx, 1)
    }
    else if (idx < 0) {
      current.push(code)
    }
    next[key] = current
  }
  selectedEnterUserCodes.value = next
}

/** 新排版：已选全部分组人员全选/取消 */
const toggleAllEnterSelectAll = () => {
  const keys = selectedEnterGroups.value || []
  if (!keys.length)
    return
  const next = { ...selectedEnterUserCodes.value }
  if (allEnterAllSelected.value) {
    for (const key of keys)
      next[key] = []
  }
  else {
    for (const key of keys)
      next[key] = (enterGroupPersonMap.value[key] || []).map(p => String(p.value))
  }
  selectedEnterUserCodes.value = next
}

/** 开线带入：只全选/取消还没进站的人，已在备线的人保持不动 */
const toggleOpenExtraSelectAll = () => {
  const keys = selectedEnterGroups.value || []
  if (!keys.length)
    return
  const extraCodes = new Set(openExtraPersons.value.map(p => String(p.value)))
  const next = { ...selectedEnterUserCodes.value }
  const clear = openExtraAllSelected.value
  for (const key of keys) {
    const kept = (next[key] || []).filter(code => !extraCodes.has(String(code)))
    if (clear) {
      next[key] = kept
      continue
    }
    const extras = (enterGroupPersonMap.value[key] || [])
      .map(p => String(p.value))
      .filter(code => extraCodes.has(code))
    next[key] = [...kept, ...extras.filter(code => !kept.includes(code))]
  }
  selectedEnterUserCodes.value = next
}

const isAllEnterPersonSelected = (userCode: string) => {
  return allEnterSelectedCodes.value.includes(String(userCode))
}

const toggleOpPerson = (userCode: string) => {
  const code = String(userCode || '').trim()
  if (!code)
    return
  const current = [...(selectedOpUserCodes.value || [])]
  const idx = current.indexOf(code)
  if (idx >= 0)
    current.splice(idx, 1)
  else
    current.push(code)
  selectedOpUserCodes.value = current
}

const toggleOpSelectAll = () => {
  if (opPersonAllSelected.value) {
    selectedOpUserCodes.value = []
    return
  }
  selectedOpUserCodes.value = opPersonOptions.value.map(p => String(p.value))
}

const isOpPersonSelected = (userCode: string) => {
  return (selectedOpUserCodes.value || []).includes(String(userCode))
}

/** 解析 userJson 为 分组 -> 人员 */
const parseRosterGroupPersonMap = (userJson?: string): Record<string, UserOption[]> => {
  const result: Record<string, UserOption[]> = {}
  for (const group of parseRosterGroups(userJson)) {
    const list: UserOption[] = []
    const exist = new Set<string>()
    for (const person of group.array || []) {
      const userCode = String(person?.userCode || '').trim()
      if (!userCode || exist.has(userCode))
        continue
      exist.add(userCode)
      const nickName = String(person?.nickName || '').trim()
      list.push({
        value: userCode,
        label: nickName ? `${userCode} ${nickName}` : userCode,
        nickName,
      })
    }
    if (list.length)
      result[group.label] = list
  }
  return result
}

const loadBatchRosterOptions = async () => {
  batchGroupPersonMap.value = {}
  batchGroupOptions.value = []
  batchGroupName.value = ''
  batchUserCodes.value = []
  const workDate = workDateText()
  const sailings = String(processContext.sailings ?? '').trim()
  if (!workDate || !sailings) {
    toast.error('缺少生产日期或班次，无法加载名单')
    return
  }
  const res = await listDayLineUser({
    workDate,
    sailings,
    pageNum: 1,
    pageSize: 100,
  })
  const rows: MesDayLineUser[] = res?.rows || []
  const myCode = String(authStore.user?.userCode || '').trim()
  const mine = myCode
    ? rows.filter(row => String(row.userCode || '').trim() === myCode)
    : []
  const target = mine.length ? mine : rows
  const merged: Record<string, UserOption[]> = {}
  for (const row of target) {
    const groupMap = parseRosterGroupPersonMap(row.userJson)
    for (const [groupKey, persons] of Object.entries(groupMap)) {
      const list = merged[groupKey] || []
      const exist = new Set(list.map(i => String(i.value)))
      for (const person of persons) {
        if (exist.has(String(person.value)))
          continue
        exist.add(String(person.value))
        list.push(person)
      }
      if (list.length)
        merged[groupKey] = list
    }
  }
  const keys = Object.keys(merged).sort((a, b) => {
    const na = Number(String(a).match(/^(\d+)/)?.[1] || Number.MAX_SAFE_INTEGER)
    const nb = Number(String(b).match(/^(\d+)/)?.[1] || Number.MAX_SAFE_INTEGER)
    return na - nb || a.localeCompare(b)
  })
  batchGroupPersonMap.value = merged
  batchGroupOptions.value = keys.map(key => ({
    label: `${key}(${merged[key]?.length || 0}人)`,
    value: key,
  }))
  // 仅一组时默认选中
  if (keys.length === 1) {
    batchGroupName.value = keys[0]
    batchUserCodes.value = []
  }
}

const resetBatchInvalidForm = () => {
  batchInvalidType.value = ''
  batchStartTime.value = ''
  batchEndTime.value = ''
  batchGroupName.value = ''
  batchUserCodes.value = []
  batchGroupPersonMap.value = {}
  batchGroupOptions.value = []
  batchStartPickerValue.value = Date.now()
  batchEndPickerValue.value = Date.now()
}

const openBatchInvalid = async () => {
  if (!lotNo.value) {
    toast.error('未找到生产批号')
    return
  }
  resetBatchInvalidForm()
  showBatchInvalidPopup.value = true
  batchInvalidLoading.value = true
  try {
    await loadBatchRosterOptions()
    if (!batchGroupOptions.value.length)
      toast.show('当前班次暂无默认名单')
  }
  finally {
    batchInvalidLoading.value = false
  }
}

const closeBatchInvalid = () => {
  showBatchInvalidPopup.value = false
}

const openBatchStartPicker = () => {
  batchStartPickerValue.value = toPickerMs(batchStartTime.value)
  showBatchStartPicker.value = true
}

const openBatchEndPicker = () => {
  batchEndPickerValue.value = toPickerMs(batchEndTime.value)
  showBatchEndPicker.value = true
}

const onBatchStartConfirm = () => {
  batchStartTime.value = formatPickerDatetime(batchStartPickerValue.value)
}

const onBatchEndConfirm = () => {
  batchEndTime.value = formatPickerDatetime(batchEndPickerValue.value)
}

const confirmBatchInvalid = () => {
  if (!batchInvalidType.value) {
    toast.error('请选择无效类型')
    return
  }
  if (!batchStartTime.value) {
    toast.error('请选择开始时间')
    return
  }
  if (!batchEndTime.value) {
    toast.error('请选择结束时间')
    return
  }
  const start = dayjs(batchStartTime.value)
  const end = dayjs(batchEndTime.value)
  if (!start.isValid() || !end.isValid() || !end.isAfter(start)) {
    toast.error('结束时间必须晚于开始时间')
    return
  }
  if (!String(batchGroupName.value || '').trim()) {
    toast.error('请选择组别')
    return
  }
  const codes = batchUserCodes.value || []
  if (!codes.length) {
    toast.error('请选择人员')
    return
  }
  let added = 0
  for (const code of codes) {
    const userCode = String(code || '').trim()
    if (!userCode)
      continue
    const opt = batchRosterOptions.value.find(i => String(i.value) === userCode)
    hoursList.unshift({
      lotNo: lotNo.value,
      userCode,
      nickName: opt?.nickName || '',
      startTime: batchStartTime.value,
      endTime: batchEndTime.value,
      section: '',
      type: TYPE_INVALID,
      invalidType: batchInvalidType.value,
      remark: '',
    })
    added += 1
  }
  showBatchInvalidPopup.value = false
  toast.success(`已添加${added}条无效工时`)
}

const unwrapUserList = (res: SysHrUser[] | ApiResult<SysHrUser[]> | undefined): SysHrUser[] => {
  if (!res)
    return []
  return Array.isArray(res) ? res : (res.data ?? [])
}

const loadUserOptions = async () => {
  const res = await http.get<SysHrUser[] | ApiResult<SysHrUser[]>>(
    '/hr/user/allIncumbency',
    { deptId: HOURS_DEPT_ID },
    { skipLoading: true },
  )
  userOptions.value = unwrapUserList(res)
    .filter(item => item.userCode)
    .map(item => ({
      value: item.userCode || '',
      label: `${item.userCode || ''} ${item.nickName || item.userName || ''}`.trim(),
      nickName: item.nickName || item.userName || '',
    }))
}

const loadHours = async () => {
  if (!lotNo.value)
    return
  const res = await http.get<ApiResult<MesUserHours[]>>('/production/mesUserHours/list', {
    lotNo: lotNo.value,
  })
  hoursList.length = 0
  hoursList.push(...(res?.data || []).map(row => ({
    ...row,
    type: resolveRowType(row),
  })))
}

const loadLogs = async () => {
  if (!lotNo.value)
    return
  const res = await listLotOpLog({ lotNo: lotNo.value })
  logList.value = res?.data || []
  // 记录变化后，若当前所选类型已不允许则清空
  if (opForm.opType && !isOpTypeAllowed(opForm.opType)) {
    opForm.opType = ''
    opForm.reasonType = ''
    opForm.groupName = ''
    opForm.section = ''
    resumeSectionPickerValue.value = ''
    extraResumePersons.value = []
    groupPickerValue.value = []
    enterSectionPickerValue.value = ''
    enterGroupOptions.value = []
    enterGroupPersonMap.value = {}
    selectedEnterGroups.value = []
    selectedEnterUserCodes.value = {}
    resetOpPersonSelection()
  }
  // 暂停/继续人员随工时刷新
  if (opForm.opType === OP_TYPE_PAUSE)
    initPausePersonSelection()
  else if (opForm.opType === OP_TYPE_RESUME)
    initResumePersonSelection()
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
  opForm.lotNo = String(processContext.lotNo || '').trim() || undefined
  await Promise.all([loadHours(), loadLogs()])
  if (opForm.opType === OP_TYPE_ENTER)
    await loadEnterGroupOptions()
}

const loadDayLineById = async (id: number) => {
  try {
    let res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (!(res.code === 200 && res.data))
      res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (res.code === 200 && res.data)
      await applyDayLine(res.data)
    else
      toast.error(res.msg || '加载生产批班次失败')
  }
  catch (err) {
    console.error('[mesLotDayLine hoursOp] load day line failed', err)
    toast.error('加载生产批班次失败')
  }
}

const addRow = (
  type: string = TYPE_VALID,
  preset?: { userCode?: string, nickName?: string },
) => {
  const resolved = normalizeType(type)
  hoursList.unshift({
    lotNo: lotNo.value,
    userCode: preset?.userCode || '',
    nickName: preset?.nickName || '',
    startTime: '',
    endTime: '',
    section: '',
    type: resolved,
    invalidType: resolved === TYPE_REST ? REASON_MEAL : '',
    remark: '',
  })
}

/** 弹层选择有效/无效/休息工时类型，取消返回 null */
const chooseHoursType = (): Promise<string | null> => {
  return new Promise((resolve) => {
    uni.showActionSheet({
      itemList: ['有效工时', '无效工时', '休息工时'],
      success: (res) => {
        if (res.tapIndex === 1)
          resolve(TYPE_INVALID)
        else if (res.tapIndex === 2)
          resolve(TYPE_REST)
        else
          resolve(TYPE_VALID)
      },
      fail: () => resolve(null),
    })
  })
}

/** 人员页签：给已有人员追加一段工时 */
const addSegForPerson = async (group: PersonHoursGroup) => {
  const type = await chooseHoursType()
  if (type == null)
    return
  addRow(type, { userCode: group.userCode, nickName: group.nickName })
}

/** 人员页签：新增人员工时（先选类型再选工号） */
const openAddPersonHours = async () => {
  const type = await chooseHoursType()
  if (type == null)
    return
  pendingPersonAddType.value = type
  userPickerTarget.value = 'personAdd'
  userPickerValue.value = ''
  showUserPicker.value = true
}

const rowIndexInHours = (row: MesUserHours) => hoursList.indexOf(row)

const nowText = () => dayjs().format('YYYY-MM-DD HH:mm:ss')

const workDateText = () => {
  const date = processContext.workDate
  if (date) {
    const parsed = dayjs(date)
    if (parsed.isValid())
      return parsed.format('YYYY-MM-DD')
  }
  return dayjs().format('YYYY-MM-DD')
}

const isOpenRow = (row: MesUserHours) => !!row.startTime && !row.endTime

const findOpenRowIndex = (userCode: string, type: string = TYPE_VALID) => {
  const targetType = normalizeType(type)
  for (let i = hoursList.length - 1; i >= 0; i--) {
    const row = hoursList[i]
    if (resolveRowType(row) !== targetType)
      continue
    if (String(row.userCode || '') === String(userCode) && isOpenRow(row))
      return i
  }
  return -1
}

const resolveRecognizedUser = (user: FaceRecognizedUser) => {
  const option = userOptions.value.find((item) => {
    if (user.userCode && String(item.value) === String(user.userCode))
      return true
    return false
  })
  const userCode = String(option?.value || user.userCode || '').trim()
  if (!userCode)
    return null
  return {
    userCode,
    nickName: option?.nickName || user.nickName || user.userName || '',
  }
}

const unwrapHoursList = (res: MesUserHours[] | ApiResult<MesUserHours[]> | undefined): MesUserHours[] => {
  if (!res)
    return []
  return Array.isArray(res) ? res : (res.data ?? [])
}

const loadOpenHours = async (userCode: string) => {
  const res = await http.get<MesUserHours[] | ApiResult<MesUserHours[]>>(
    '/production/mesUserHours/open',
    { userCode },
    { skipLoading: true },
  )
  return unwrapHoursList(res)
}

const confirmClockOutOpenHours = async (userCode: string, nickName: string) => {
  const openRows = await loadOpenHours(userCode)
  const others = openRows.filter(row => String(row.lotNo || '') !== String(lotNo.value || ''))
  if (!others.length)
    return true
  const name = nickName || userCode
  const modalRes = await uni.showModal({
    title: '未完结上工',
    content: `${name}当前存在未完结的上工记录，是否下工？`,
    confirmText: '是',
    cancelText: '否(多份工时一起算)',
  })
  if (!modalRes.confirm)
    return true
  const res = await http.post<ApiResult<unknown>>('/production/mesUserHours/clockOutOpen', {
    userCode,
    lotNo: lotNo.value,
  })
  if (res.code === 200)
    return true
  toast.error(res.msg || '下工失败')
  return false
}

const persistHours = async (stay = false) => {
  if (!lotNo.value) {
    toast.error('未找到生产批号')
    return false
  }
  const rows = hoursList.filter(row => row.userCode || row.nickName || row.startTime || row.endTime)
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    const rowType = resolveRowType(row)
    const isNonValid = rowType !== TYPE_VALID
    const tabList = rowType === TYPE_INVALID
      ? invalidHoursList.value
      : rowType === TYPE_REST
        ? restHoursList.value
        : validHoursList.value
    const tabIndex = tabList.indexOf(row)
    const typeName = rowType === TYPE_INVALID ? '无效工时' : rowType === TYPE_REST ? '休息工时' : '有效工时'
    const rowLabel = `${typeName}第${(tabIndex >= 0 ? tabIndex : i) + 1}行`
    if (!row.userCode) {
      toast.error(`${rowLabel}请选择工号`)
      return false
    }
    if (!row.nickName) {
      toast.error(`${rowLabel}请完善姓名`)
      return false
    }
    if (!row.startTime) {
      toast.error(`${rowLabel}请选择开始时间`)
      return false
    }
    // 手动保存时：有效工时允许未填结束时间；无效/休息仍要求结束时间与类型
    // 扫脸上工自动保存（stay）同样允许未下工
    if (!stay) {
      if (isNonValid) {
        if (!row.endTime) {
          toast.error(`${rowLabel}请选择结束时间`)
          return false
        }
        if (!row.invalidType) {
          toast.error(`${rowLabel}请选择暂停原因`)
          return false
        }
      }
      else if (!row.section) {
        toast.error(`${rowLabel}请选择工段`)
        return false
      }
    }
    if (row.endTime) {
      const start = dayjs(row.startTime)
      const end = dayjs(row.endTime)
      if (!end.isAfter(start)) {
        toast.error(`${rowLabel}结束时间必须晚于开始时间`)
        return false
      }
    }
  }
  btnLoading.value = true
  try {
    const payload = rows.map((row) => {
      const rowType = resolveRowType(row)
      const isNonValid = rowType !== TYPE_VALID
      return {
        userCode: row.userCode,
        nickName: row.nickName,
        startTime: row.startTime,
        endTime: row.endTime || undefined,
        section: isNonValid ? undefined : (row.section || undefined),
        type: rowType,
        invalidType: isNonValid ? (row.invalidType || undefined) : undefined,
        remark: String(row.remark || '').trim() || undefined,
      }
    })
    const res = await http.post<ApiResult<unknown>>(`/production/mesUserHours/saveBatch/${encodeURIComponent(lotNo.value)}`, payload)
    if (res.code === 200) {
      if (stay) {
        await loadHours()
      }
      else {
        toast.success('保存成功')
        uni.navigateBack()
      }
      return true
    }
    toast.error(res.msg || '保存失败')
    return false
  }
  finally {
    btnLoading.value = false
  }
}

const clockInPerson = async (userCode: string, nickName: string, type: string = currentType.value) => {
  const targetType = normalizeType(type)
  if (findOpenRowIndex(userCode, targetType) >= 0) {
    toast.show(`${nickName || userCode}已在岗`)
    return false
  }
  const canContinue = await confirmClockOutOpenHours(userCode, nickName)
  if (!canContinue)
    return false
  hoursList.push({
    lotNo: lotNo.value,
    userCode,
    nickName,
    startTime: nowText(),
    endTime: '',
    type: targetType,
  })
  const saved = await persistHours(true)
  if (saved)
    toast.success(`上工：${nickName || userCode}`)
  return saved
}

const applyFaceClock = async (users: FaceRecognizedUser[], type: string = currentType.value) => {
  const targetType = normalizeType(type)
  const okNames: string[] = []
  const skipNames: string[] = []
  for (const user of users) {
    const resolved = resolveRecognizedUser(user)
    if (!resolved) {
      skipNames.push(user.nickName || user.userName || String(user.userId))
      continue
    }
    const label = resolved.nickName || resolved.userCode
    if (findOpenRowIndex(resolved.userCode, targetType) >= 0) {
      skipNames.push(`${label}已在岗`)
      continue
    }
    const canContinue = await confirmClockOutOpenHours(resolved.userCode, resolved.nickName)
    if (!canContinue)
      continue
    hoursList.push({
      lotNo: lotNo.value,
      userCode: resolved.userCode,
      nickName: resolved.nickName,
      startTime: nowText(),
      endTime: '',
      type: targetType,
    })
    okNames.push(label)
  }
  if (!okNames.length) {
    toast.show(skipNames.length ? skipNames.join('；') : '未匹配到可登记人员')
    return
  }
  const saved = await persistHours(true)
  if (saved)
    toast.success(`上工：${okNames.join('、')}`)
}

/** mode=clock：直接上工；resume：补充到继续人员选项 */
const scanFace = (mode: 'clock' | 'resume' = 'clock') => {
  if (scanning.value || btnLoading.value)
    return
  if (!lotNo.value) {
    toast.error('未找到生产批号')
    return
  }
  if (mode === 'resume' && !ensureResumeSection())
    return
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['camera'],
    success: async (res) => {
      const path = res.tempFilePaths?.[0]
      if (!path)
        return
      scanning.value = true
      try {
        const rec = await recognizeFaces(path, { limit: 0, predictionCount: 1 })
        if (rec?.code !== 200) {
          toast.error(rec?.msg || '识别失败')
          return
        }
        const users = rec.data?.users || []
        if (!users.length) {
          toast.show((rec.data?.faceCount || 0) > 0 ? '未匹配到已录入员工' : '未检测到人脸，请重新拍摄')
          return
        }
        if (mode === 'resume') {
          const okNames: string[] = []
          for (const user of users) {
            const resolved = resolveRecognizedUser(user)
            if (!resolved) {
              continue
            }
            addResumeExtraPerson(resolved.userCode, resolved.nickName)
            okNames.push(resolved.nickName || resolved.userCode)
          }
          if (!okNames.length) {
            toast.show('未匹配到可登记人员')
            return
          }
          toast.success(`已补充：${okNames.join('、')}`)
          return
        }
        await applyFaceClock(users)
      }
      catch (e: any) {
        toast.error(e?.message || e?.msg || '识别失败')
      }
      finally {
        scanning.value = false
      }
    },
    fail: (err) => {
      if (String(err?.errMsg || '').includes('cancel'))
        return
      toast.error('打开相机失败，请检查摄像头权限')
    },
  })
}

const scanLaborBadge = async (mode: 'clock' | 'resume' = 'clock') => {
  if (scanning.value || btnLoading.value)
    return
  if (!lotNo.value) {
    toast.error('未找到生产批号')
    return
  }
  if (mode === 'resume' && !ensureResumeSection())
    return
  try {
    const res = await scanCode({
      scanType: ['qrCode', 'barCode'],
    })
    const scan = String(res?.result || '').trim()
    if (!scan) {
      toast.error('未识别到工牌')
      return
    }
    scanning.value = true
    try {
      const apiRes = await http.get<ApiResult<{ productionCode?: string, userName?: string }>>(
        '/production/mesUserHours/laborByBadge',
        { scan, date: workDateText() },
      )
      if (apiRes?.code !== 200 || !apiRes.data) {
        toast.error(apiRes?.msg || '未找到劳务工信息')
        return
      }
      const userCode = String(apiRes.data.productionCode || '').trim()
      const nickName = String(apiRes.data.userName || '').trim()
      if (!userCode) {
        toast.error('工牌未绑定生产编号')
        return
      }
      if (!nickName) {
        toast.error('未获取到劳务工姓名')
        return
      }
      if (mode === 'resume') {
        const existed = opPersonOptions.value.some(p => String(p.value) === userCode)
        addResumeExtraPerson(userCode, nickName)
        toast.success(existed ? `已勾选：${nickName}` : `已补充：${nickName}`)
        return
      }
      await clockInPerson(userCode, nickName)
    }
    finally {
      scanning.value = false
    }
  }
  catch (error: any) {
    if (String(error?.errMsg || '').includes('cancel'))
      return
    toast.error('扫码失败，请重试')
  }
}

const removeRow = (row: MesUserHours) => {
  const index = rowIndexInHours(row)
  if (index >= 0)
    hoursList.splice(index, 1)
}

const openUserPicker = (row: MesUserHours) => {
  userPickerTarget.value = 'hours'
  activeIndex.value = rowIndexInHours(row)
  userPickerValue.value = row.userCode || ''
  showUserPicker.value = true
}

const onUserConfirm = (payload: { value: string, selectedItem: UserOption }) => {
  if (userPickerTarget.value === 'resume') {
    const code = String(payload.value || '').trim()
    const name = String(payload.selectedItem?.nickName || payload.selectedItem?.label || code).trim()
    if (!code) {
      toast.error('请选择人员')
      return
    }
    if (!ensureResumeSection())
      return
    const existed = opPersonOptions.value.some(p => String(p.value) === code)
    addResumeExtraPerson(code, name)
    toast.success(existed ? `已勾选：${name || code}` : `已补充：${name || code}`)
    userPickerTarget.value = 'hours'
    return
  }
  if (userPickerTarget.value === 'personAdd') {
    const code = String(payload.value || '').trim()
    const name = String(payload.selectedItem?.nickName || payload.selectedItem?.label || code).trim()
    if (!code) {
      toast.error('请选择人员')
      return
    }
    addRow(pendingPersonAddType.value, { userCode: code, nickName: name })
    userPickerTarget.value = 'hours'
    return
  }
  const row = hoursList[activeIndex.value]
  if (!row)
    return
  row.userCode = String(payload.value || '')
  row.nickName = payload.selectedItem?.nickName || ''
}

const openTimePicker = (row: MesUserHours, field: 'startTime' | 'endTime') => {
  activeIndex.value = rowIndexInHours(row)
  timeField.value = field
  timePickerValue.value = toPickerMs(row[field])
  showTimePicker.value = true
}

const onTimeConfirm = () => {
  const row = hoursList[activeIndex.value]
  if (!row)
    return
  row[timeField.value] = formatPickerDatetime(timePickerValue.value)
}

const openSectionPicker = (row: MesUserHours) => {
  activeIndex.value = rowIndexInHours(row)
  sectionPickerValue.value = row.section || ''
  showSectionPicker.value = true
}

const onSectionConfirm = () => {
  const row = hoursList[activeIndex.value]
  if (!row)
    return
  row.section = String(sectionPickerValue.value || '')
}

/** 人员表：仅无效工时可改暂停原因 */
const openInvalidTypePicker = (row: MesUserHours) => {
  if (!isInvalidTypeRow(row))
    return
  activeIndex.value = rowIndexInHours(row)
  invalidTypePickerValue.value = row.invalidType || ''
  showInvalidTypePicker.value = true
}

const onInvalidTypeConfirm = () => {
  const row = hoursList[activeIndex.value]
  if (!row)
    return
  row.invalidType = String(invalidTypePickerValue.value || '')
}

const onRestTypeConfirm = () => {
  const row = hoursList[activeIndex.value]
  if (!row)
    return
  row.invalidType = String(restTypePickerValue.value || REASON_MEAL)
}

const submitHours = async () => {
  await persistHours(false)
}

const openGroupPicker = () => {
  if (opForm.opType !== OP_TYPE_ENTER)
    return
  if (enterGroupLoading.value) {
    toast.show('分组加载中...')
    return
  }
  if (!enterGroupOptions.value.length) {
    toast.error('当前班次暂无可用分组，请先维护每日产线人员名单')
    return
  }
  groupPickerValue.value = [...selectedEnterGroups.value]
  showGroupPicker.value = true
}

const openEnterSectionPicker = (groupKey?: string) => {
  if (opForm.opType !== OP_TYPE_ENTER)
    return
  const key = String(groupKey || activeEnterGroup.value || '').trim()
  if (!key)
    return
  enterSectionEditGroup.value = key
  enterSectionPickerValue.value = enterGroupSectionMap.value[key] || ''
  showEnterSectionPicker.value = true
}

watch(() => opForm.opType, async (val) => {
  if (val && !isOpTypeAllowed(val)) {
    toast.error(validateOpOrder(val) || '当前不可选择该操作')
    opForm.opType = ''
    return
  }
  if (val === OP_TYPE_ENTER)
    opForm.reasonType = REASON_PREP
  else if (val === OP_TYPE_EXIT)
    opForm.reasonType = REASON_CLEAN
  else if (val !== OP_TYPE_PAUSE)
    opForm.reasonType = ''
  if (val === OP_TYPE_ENTER) {
    resetOpPersonSelection()
    await loadEnterGroupOptions(true)
    return
  }
  if (val === OP_TYPE_OPEN) {
    extraResumePersons.value = []
    resetOpPersonSelection()
    await loadEnterGroupOptions(false)
    return
  }
  opForm.groupName = ''
  opForm.section = ''
  groupPickerValue.value = []
  enterSectionPickerValue.value = ''
  enterGroupOptions.value = []
  enterGroupSectionMap.value = {}
  enterGroupPersonMap.value = {}
  selectedEnterGroups.value = []
  selectedEnterUserCodes.value = {}
  enterGroupTabIndex.value = 0
  if (val === OP_TYPE_PAUSE) {
    extraResumePersons.value = []
    initPausePersonSelection()
    return
  }
  if (val === OP_TYPE_EXIT) {
    extraResumePersons.value = []
    initExitPersonSelection()
    return
  }
  if (val === OP_TYPE_CLEAN || val === OP_TYPE_CLOSE) {
    extraResumePersons.value = []
    resetOpPersonSelection()
    return
  }
  if (val === OP_TYPE_RESUME) {
    initResumePersonSelection()
    return
  }
  extraResumePersons.value = []
  resetOpPersonSelection()
})

watch(groupPickerValue, (val) => {
  if (opForm.opType !== OP_TYPE_ENTER && opForm.opType !== OP_TYPE_OPEN)
    return
  const keys = Array.isArray(val) ? val.map(v => String(v || '').trim()).filter(Boolean) : []
  const prev = selectedEnterGroups.value.join(',')
  const next = keys.join(',')
  if (prev === next)
    return
  applyEnterGroupsSelection(keys)
})

watch(enterSectionPickerValue, (val) => {
  const key = enterSectionEditGroup.value || activeEnterGroup.value
  if (!key)
    return
  enterGroupSectionMap.value = {
    ...enterGroupSectionMap.value,
    [key]: val || '',
  }
  if (selectedEnterGroups.value.length === 1)
    opForm.section = val || ''
})

const resetOpForm = () => {
  opForm.opType = ''
  opForm.reasonType = ''
  opForm.groupName = ''
  opForm.section = ''
  opForm.nickNames = undefined
  opForm.remark = ''
  resumeSectionPickerValue.value = ''
  extraResumePersons.value = []
  groupPickerValue.value = []
  enterSectionPickerValue.value = ''
  enterGroupOptions.value = []
  enterGroupSectionMap.value = {}
  enterGroupPersonMap.value = {}
  selectedEnterGroups.value = []
  selectedEnterUserCodes.value = {}
  enterGroupTabIndex.value = 0
  resetOpPersonSelection()
}

/** 姓名去重保序，逗号分隔 */
const joinPersonNames = (persons: UserOption[]) => {
  const seen = new Set<string>()
  const unique: string[] = []
  for (const person of persons) {
    const name = String(person.nickName || person.label || '').trim()
    if (!name || seen.has(name))
      continue
    seen.add(name)
    unique.push(name)
  }
  return unique.join(',')
}

/**
 * 每一步操作记录当次人员名单：
 * 进站=带入的人；开线=已在岗 + 本次到岗；暂停/继续/出站=勾选的人；清线=留下清线的人；结单=做过清线的人
 */
const buildOpNickNames = () => {
  const type = opForm.opType
  if (type === OP_TYPE_ENTER) {
    const selected = new Set(allEnterSelectedCodes.value)
    return joinPersonNames(allEnterPersons.value.filter(p => selected.has(String(p.value))))
  }
  if (type === OP_TYPE_OPEN) {
    return joinPersonNames([
      ...openPersonOptions.value,
      ...openExtraPersons.value.filter(p => allEnterSelectedCodes.value.includes(String(p.value))),
    ])
  }
  if (type === OP_TYPE_PAUSE || type === OP_TYPE_RESUME || type === OP_TYPE_EXIT) {
    const selected = new Set(selectedOpUserCodes.value.map(c => String(c)))
    return joinPersonNames(opPersonOptions.value.filter(p => selected.has(String(p.value))))
  }
  if (type === OP_TYPE_CLEAN) {
    return joinPersonNames(cleanStayPersonOptions.value)
  }
  if (type === OP_TYPE_CLOSE) {
    const map = new Map<string, UserOption>()
    for (const row of hoursList) {
      if (String(row.invalidType || '').trim() !== REASON_CLEAN)
        continue
      const code = String(row.userCode || '').trim()
      if (!code || map.has(code))
        continue
      map.set(code, {
        value: code,
        label: row.nickName || code,
        nickName: row.nickName || '',
      })
    }
    return joinPersonNames([...map.values()])
  }
  return ''
}

watch(resumeSectionPickerValue, (val) => {
  if (opForm.opType !== OP_TYPE_RESUME)
    return
  opForm.section = val || ''
})

const buildGroupNickNames = (key: string, userCodes: string[]) => {
  const allow = new Set(userCodes)
  const nickNames: Record<string, string> = {}
  for (const person of enterGroupPersonMap.value[key] || []) {
    const code = String(person.value || '').trim()
    if (!code || !allow.has(code))
      continue
    nickNames[code] = String(person.nickName || person.label || code).trim() || code
  }
  return nickNames
}

const buildEnterGroupsPayload = () => {
  const groups = []
  for (const key of selectedEnterGroups.value) {
    const section = String(enterGroupSectionMap.value[key] || '').trim()
    const userCodes = (selectedEnterUserCodes.value[key] || [])
      .map(c => String(c || '').trim())
      .filter(Boolean)
    groups.push({
      groupName: key,
      section,
      userCodes,
      nickNames: buildGroupNickNames(key, userCodes),
    })
  }
  return groups
}

/** 开线带入：只提交还没进站的人，已在备线的人由开线收口 */
const buildOpenExtraGroupsPayload = () => {
  const openCodes = openUserCodeSet.value
  const groups = []
  for (const key of selectedEnterGroups.value) {
    const section = String(enterGroupSectionMap.value[key] || '').trim()
    const userCodes = (selectedEnterUserCodes.value[key] || [])
      .map(c => String(c || '').trim())
      .filter(code => code && !openCodes.has(code))
    if (!userCodes.length)
      continue
    groups.push({
      groupName: key,
      section,
      userCodes,
      nickNames: buildGroupNickNames(key, userCodes),
    })
  }
  return groups.length ? groups : undefined
}

/** 列表页同款操作入口（工时页头部宫格） */
const mesLotCache = reactive<Record<string, MesLot>>({})

const ensureMesLot = async (lotNo?: string): Promise<MesLot | null> => {
  const key = String(lotNo ?? '').trim()
  if (!key)
    return null
  if (mesLotCache[key]?.id)
    return mesLotCache[key]
  try {
    const res = await http.get<ApiResult<MesLot>>(`/production/mesLotActual/getByLotNo/${key}`)
    if (res?.code === 200 && res?.data) {
      mesLotCache[key] = res.data
      return res.data
    }
  }
  catch (err) {
    console.error('[mesLotDayLine hoursOp] 获取 MES Lot 失败', err)
  }
  return null
}

const requireMesLot = async () => {
  const lotNo = String(processContext.lotNo ?? '').trim()
  if (!lotNo) {
    toast.error('生产批为空')
    return null
  }
  const mesLot = await ensureMesLot(lotNo)
  if (!mesLot?.id) {
    toast.error('未找到生产批信息')
    return null
  }
  return mesLot
}

const requireCurrentDayLineId = () => {
  const id = lotDayId.value || resolveDayLineId(processContext)
  if (!id) {
    toast.error('未关联线长报工')
    return undefined
  }
  return id
}

const shortcutItems = computed<ShortcutItem[]>(() => {
  const canMakeUp = String(processContext.mb005 ?? '') === '103'
  return [
    { key: 'nums', label: '报工', icon: 'menu-unfold', color: '#6b5bd4' },
    { key: 'materialLog', label: '物料', icon: 'menu-unfold', color: '#6b5bd4' },
    { key: 'productionLog', label: '生产记录表', icon: 'menu-unfold', color: '#6b5bd4' },
    { key: 'makeUp', label: '工艺', icon: 'menu-unfold', color: '#6b5bd4', disabled: !canMakeUp },
    { key: 'equipment', label: '设备点检', icon: 'menu-unfold', color: '#4b8f86' },
    { key: 'material', label: '物料点检', icon: 'menu-unfold', color: '#4b8f86' },
    { key: 'inspection', label: '巡检', icon: 'menu-unfold', color: '#6b5bd4' },
    { key: 'sample', label: '裸品取样', icon: 'menu-unfold', color: '#4b8f86' },
    { key: 'lot', label: '物料批', icon: 'menu-unfold', color: '#4b8f86' },
    { key: 'open', label: '开线点检', icon: 'edit', color: '#409eff' },
    { key: 'first', label: '首件确认', icon: 'edit', color: '#409eff' },
    { key: 'close', label: '清线', icon: 'edit', color: '#909399' },
    { key: 'clean', label: '清洁消毒', icon: 'menu-unfold', color: '#4b8f86' },
    { key: 'exception', label: '异常', icon: 'menu-unfold', color: '#6b5bd4' },
    { key: 'print', label: '打印', icon: 'menu-unfold', color: '#409eff', disabled: printLoading.value },
  ]
})

const formatLabelDate = (value?: string) => {
  if (!value)
    return ''
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY.MM.DD') : String(value).trim()
}

const handlePrintLabel = async () => {
  if (printLoading.value)
    return
  if (!isH5PrintSupported()) {
    toast.error('半成品标签打印仅支持 H5，请在电脑浏览器中使用')
    return
  }
  const itemName = String(
    (processContext as MesLotDayLine & { itemName?: string }).itemName
    || processContext.productName
    || '',
  ).trim()
  const itemCode = String(processContext.itemCode || processContext.productNo || '').trim()
  if (!itemName && !itemCode && !String(processContext.lotCode || '').trim()) {
    toast.error('当前排班缺少可打印的产品信息')
    return
  }
  printLoading.value = true
  try {
    uni.showLoading({ title: '正在打印...', mask: true })
    const setup = await printSemiFinishedLabel({
      itemName,
      itemCode,
      lotCode: String(processContext.lotCode || '').trim(),
      productionDate: formatLabelDate(processContext.workDate),
      // 皮重/净重/桶数/储存/效期/检验状态：暂无业务字段，先留空对齐模板
      tareWeightKg: '',
      netWeightKg: '',
      barrelCount: '',
      storageCondition: '',
      expiryDate: '',
      inspectionStatus: '',
    }, {
      widthMm: 100,
      heightMm: 70,
      // 本标签走 PPLB；请选择 Argox CP-2140M PPLB
      language: 'pplb',
      forceSelect: false,
    })
    toast.success(`已发送到 ${setup.printerName || '打印机'}`)
  }
  catch (error) {
    const message = error instanceof Error ? error.message : '打印失败'
    if (message.includes('用户取消'))
      return
    toast.error(message)
  }
  finally {
    printLoading.value = false
    uni.hideLoading()
  }
}

const navigateToWorkReport = () => {
  const id = requireCurrentDayLineId()
  if (!id)
    return
  uni.navigateTo({
    url: `/pagesProd/workReport/index?lotDayId=${id}`,
    success: (res) => {
      res.eventChannel.emit('init', id)
    },
  })
}

const navigateToProductionLog = () => {
  const lotNo = String(processContext.lotNo ?? '').trim()
  if (!lotNo) {
    toast.error('生产批为空')
    return
  }
  uni.navigateTo({
    url: `/pagesProd/mesLot/mesLotDayLine/productionLog?lotNo=${encodeURIComponent(lotNo)}`,
  })
}

const navigateToMaterialLog = () => {
  const id = requireCurrentDayLineId()
  if (!id)
    return
  uni.navigateTo({
    url: `/pagesProd/mesLot/mesLotDayLine/material?lotDayId=${id}`,
    success: (res) => {
      res.eventChannel.emit('init', { ...processContext })
    },
  })
}

const navigateToMakeUp = () => {
  if (String(processContext.mb005 ?? '') !== '103') {
    toast.error('当前品类不支持工艺')
    return
  }
  const id = requireCurrentDayLineId()
  if (!id)
    return
  uni.navigateTo({
    url: `/pagesProd/mesLot/mesLotDayLine/makeUp?lotDayId=${id}`,
    success: (res) => {
      res.eventChannel.emit('init', { ...processContext })
    },
  })
}

const navigateToEquipment = async () => {
  const mesLot = await requireMesLot()
  if (!mesLot)
    return
  uni.navigateTo({
    url: '/pagesProd/mesLot/equipment/index',
    success: (res) => {
      res.eventChannel.emit('init', mesLot.id, processContext.lineNo)
    },
  })
}

const navigateToMaterial = async () => {
  const mesLot = await requireMesLot()
  if (!mesLot)
    return
  uni.navigateTo({
    url: '/pagesProd/mesLot/material',
    success: (res) => {
      res.eventChannel.emit('init', mesLot.id)
    },
  })
}

const navigateToInspection = () => {
  const id = requireCurrentDayLineId()
  if (!id)
    return
  uni.navigateTo({
    url: `/pagesProd/mesLot/inspection/index?lotDayId=${id}`,
    success: (res) => {
      res.eventChannel.emit('init', id)
    },
  })
}

const navigateToSample = () => {
  const id = requireCurrentDayLineId()
  if (!id)
    return
  uni.navigateTo({
    url: '/pagesProd/mesLot/sample',
    success: (res) => {
      res.eventChannel.emit('init', id)
    },
  })
}

const navigateToLot = () => {
  const lotNo = String(processContext.lotNo ?? '').trim()
  if (!lotNo) {
    toast.error('生产批为空')
    return
  }
  uni.navigateTo({
    url: '/pagesProd/mesLot/lot/index',
    success: (res) => {
      res.eventChannel.emit('init', lotNo)
    },
  })
}

const navigateToJson = (type: MesLotDayLineJsonType) => {
  const id = requireCurrentDayLineId()
  if (!id)
    return
  uni.navigateTo({
    url: '/pagesQc/mesLot/day/df',
    success: (res) => {
      res.eventChannel.emit('init', {
        id,
        type,
        auditFlag: false,
      })
    },
  })
}

const navigateToClean = async () => {
  const mesLot = await requireMesLot()
  if (!mesLot)
    return
  uni.navigateTo({
    url: '/pagesProd/mesLot/df',
    success: (res) => {
      res.eventChannel.emit('init', { id: mesLot.id, type: 'clean' })
    },
  })
}

const navigateToEquipmentException = () => {
  const id = requireCurrentDayLineId()
  if (!id)
    return
  uni.navigateTo({
    url: `/pagesProd/equipmentException/list?lotDayId=${id}`,
    success: (res) => {
      res.eventChannel.emit('init', id)
    },
  })
}

const handleShortcutClick = (item: ShortcutItem) => {
  if (item.disabled)
    return
  switch (item.key) {
    case 'materialLog':
      navigateToMaterialLog()
      break
    case 'nums':
      navigateToWorkReport()
      break
    case 'productionLog':
      navigateToProductionLog()
      break
    case 'print':
      void handlePrintLabel()
      break
    case 'makeUp':
      navigateToMakeUp()
      break
    case 'equipment':
      void navigateToEquipment()
      break
    case 'material':
      void navigateToMaterial()
      break
    case 'inspection':
      navigateToInspection()
      break
    case 'sample':
      navigateToSample()
      break
    case 'lot':
      navigateToLot()
      break
    case 'open':
      navigateToJson('open')
      break
    case 'first':
      navigateToJson('first')
      break
    case 'close':
      navigateToJson('close')
      break
    case 'clean':
      void navigateToClean()
      break
    case 'exception':
      navigateToEquipmentException()
      break
  }
}

const submitOpForm = async () => {
  if (!lotNo.value) {
    toast.error('未找到生产批号')
    return
  }
  const orderError = validateOpOrder(opForm.opType || '')
  if (orderError) {
    toast.error(orderError)
    return
  }
  if (opForm.opType === OP_TYPE_PAUSE && !opForm.reasonType) {
    toast.error('暂停时请选择暂停原因')
    return
  }
  if (opForm.opType === OP_TYPE_ENTER) {
    if (enterGroupLoading.value) {
      toast.show('分组加载中，请稍候')
      return
    }
    if (!enterGroupOptions.value.length) {
      toast.error('当前班次暂无可用分组，请先维护每日产线人员名单')
      return
    }
    if (!selectedEnterGroups.value.length) {
      toast.error('请选择带入工时的分组')
      return
    }
    for (const key of selectedEnterGroups.value) {
      if (!String(enterGroupSectionMap.value[key] || '').trim()) {
        toast.error(`分组「${key}」请选择工段`)
        return
      }
      const codes = selectedEnterUserCodes.value[key] || []
      if (!codes.length) {
        toast.error(`分组「${key}」请选择人员`)
        return
      }
    }
  }
  if (opForm.opType === OP_TYPE_OPEN) {
    if (enterGroupLoading.value && selectedEnterGroups.value.length) {
      toast.show('分组加载中，请稍候')
      return
    }
    const openCodes = openUserCodeSet.value
    let selectedExtraCount = 0
    for (const key of selectedEnterGroups.value) {
      if (!String(enterGroupSectionMap.value[key] || '').trim()) {
        toast.error(`分组「${key}」请选择工段`)
        return
      }
      const rosterExtras = (enterGroupPersonMap.value[key] || [])
        .map(p => String(p.value || '').trim())
        .filter(code => code && !openCodes.has(code))
      const selectedExtras = (selectedEnterUserCodes.value[key] || [])
        .map(c => String(c || '').trim())
        .filter(code => code && !openCodes.has(code))
      if (rosterExtras.length && !selectedExtras.length) {
        toast.error(`分组「${key}」请选择人员`)
        return
      }
      selectedExtraCount += selectedExtras.length
    }
    if (!openPersonOptions.value.length && !selectedExtraCount) {
      toast.error('请选择到岗人员后再开线')
      return
    }
  }
  if (opForm.opType === OP_TYPE_EXIT) {
    if (!openPersonOptions.value.length) {
      toast.error('当前没有未下线人员，无法出站')
      return
    }
  }
  if (opForm.opType === OP_TYPE_PAUSE) {
    if (!opPersonOptions.value.length) {
      toast.error('当前没有未下工人员')
      return
    }
    if (!selectedOpUserCodes.value.length) {
      toast.error('请选择要暂停的人员')
      return
    }
  }
  if (opForm.opType === OP_TYPE_RESUME) {
    if (!opPersonOptions.value.length) {
      toast.error('没有可继续的人员')
      return
    }
    if (!selectedOpUserCodes.value.length) {
      toast.error('请选择要继续的人员')
      return
    }
    // 有扫脸/扫码/手动补充人员时必须先选工段
    const lastBatchCodes = new Set(lastBatchPersonOptions.value.map(p => String(p.value)))
    const hasExtraSelected = selectedOpUserCodes.value.some(c => !lastBatchCodes.has(String(c)))
    if (hasExtraSelected && !String(opForm.section || '').trim()) {
      toast.error('补充人员请先选择工段')
      return
    }
  }
  opBtnLoading.value = true
  try {
    const openGroups = opForm.opType === OP_TYPE_OPEN ? buildOpenExtraGroupsPayload() : undefined
    const enterGroups = opForm.opType === OP_TYPE_ENTER ? buildEnterGroupsPayload() : openGroups
    const needUserCodes = opForm.opType === OP_TYPE_PAUSE
      || opForm.opType === OP_TYPE_RESUME
      || opForm.opType === OP_TYPE_EXIT
    const resumeNickNames: Record<string, string> | undefined = (() => {
      if (opForm.opType !== OP_TYPE_RESUME || !extraResumePersons.value.length)
        return undefined
      const map: Record<string, string> = {}
      for (const p of extraResumePersons.value) {
        const code = String(p.value || '').trim()
        if (!code)
          continue
        map[code] = String(p.nickName || p.label || code).trim() || code
      }
      return Object.keys(map).length ? map : undefined
    })()
    const opNickNames = buildOpNickNames() || undefined
    const autoReason = opForm.opType === OP_TYPE_ENTER
      ? REASON_PREP
      : (opForm.opType === OP_TYPE_EXIT
          ? REASON_CLEAN
          : (opForm.opType === OP_TYPE_PAUSE ? opForm.reasonType : undefined))
    const res = await addLotOpLog({
      lotNo: lotNo.value,
      opType: opForm.opType,
      reasonType: autoReason,
      groupName: (opForm.opType === OP_TYPE_ENTER || opForm.opType === OP_TYPE_OPEN)
        && selectedEnterGroups.value.length
        ? selectedEnterGroups.value.join(',')
        : undefined,
      section: opForm.opType === OP_TYPE_ENTER && enterGroups?.length === 1
        ? enterGroups[0].section
        : (opForm.opType === OP_TYPE_RESUME ? (String(opForm.section || '').trim() || undefined) : undefined),
      groups: enterGroups,
      userCodes: needUserCodes ? [...selectedOpUserCodes.value] : undefined,
      extraNickNames: resumeNickNames,
      nickNames: opNickNames,
      workDate: (opForm.opType === OP_TYPE_ENTER || (opForm.opType === OP_TYPE_OPEN && openGroups?.length))
        ? (String(processContext.workDate || '').trim() || undefined)
        : undefined,
      sailings: (opForm.opType === OP_TYPE_ENTER || (opForm.opType === OP_TYPE_OPEN && openGroups?.length))
        ? (String(processContext.sailings ?? '').trim() || undefined)
        : undefined,
      remark: String(opForm.remark || '').trim() || undefined,
    })
    if (res.code === 200) {
      toast.success('保存成功')
      resetOpForm()
      await Promise.all([loadLogs(), loadHours()])
      return
    }
    toast.error(res.msg || '保存失败')
  }
  finally {
    opBtnLoading.value = false
  }
}

let eventChannel: UniApp.EventChannel | null = null

onLoad((options) => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', applyDayLine)

  void loadUserOptions()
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
  <SearchSelect
    v-model="userPickerValue"
    v-model:visible="showUserPicker"
    title="选择工号"
    placeholder="搜索工号或姓名"
    :options="userOptions"
    :search-keys="['label', 'value', 'nickName']"
    search-hint="人员较多，请输入工号或姓名搜索"
    @confirm="onUserConfirm"
  />
  <wd-datetime-picker
    v-model="timePickerValue"
    v-model:visible="showTimePicker"
    type="datetime"
    @confirm="onTimeConfirm"
  />
  <wd-select-picker
    v-model="groupPickerValue"
    v-model:visible="showGroupPicker"
    type="checkbox"
    title="带入分组（可多选）"
    :columns="enterGroupOptions"
  />
  <wd-select-picker
    v-model="enterSectionPickerValue"
    v-model:visible="showEnterSectionPicker"
    type="radio"
    title="工段"
    :columns="sectionOptions"
  />
  <wd-select-picker
    v-model="resumeSectionPickerValue"
    v-model:visible="showResumeSectionPicker"
    type="radio"
    title="补充人员工段"
    :columns="sectionOptions"
  />
  <wd-select-picker
    v-model="sectionPickerValue"
    v-model:visible="showSectionPicker"
    type="radio"
    title="工段"
    :columns="sectionOptions"
    @confirm="onSectionConfirm"
  />
  <wd-select-picker
    v-model="invalidTypePickerValue"
    v-model:visible="showInvalidTypePicker"
    type="radio"
    title="无效类型"
    :columns="invalidTypeOptions"
    @confirm="onInvalidTypeConfirm"
  />
  <wd-select-picker
    v-model="restTypePickerValue"
    v-model:visible="showRestTypePicker"
    type="radio"
    title="休息类型"
    :columns="restTypeOptions"
    @confirm="onRestTypeConfirm"
  />
  <wd-select-picker
    v-model="batchInvalidType"
    v-model:visible="showBatchInvalidTypePicker"
    type="radio"
    title="无效类型"
    :columns="invalidTypeOptions"
  />
  <wd-datetime-picker
    v-model="batchStartPickerValue"
    v-model:visible="showBatchStartPicker"
    type="datetime"
    @confirm="onBatchStartConfirm"
  />
  <wd-datetime-picker
    v-model="batchEndPickerValue"
    v-model:visible="showBatchEndPicker"
    type="datetime"
    @confirm="onBatchEndConfirm"
  />
  <wd-select-picker
    v-model="batchGroupName"
    v-model:visible="showBatchGroupPicker"
    type="radio"
    title="选择组别"
    :columns="batchGroupOptions"
  />
  <wd-select-picker
    v-model="batchUserCodes"
    v-model:visible="showBatchUserPicker"
    type="checkbox"
    title="组别人员"
    filterable
    :columns="batchRosterOptions"
  />
  <wd-popup
    v-model="showBatchInvalidPopup"
    position="top"
    closable
    safe-area-inset-top
    custom-style="border-radius: 0 0 24rpx 24rpx;"
  >
    <view class="batch-popup">
      <view class="batch-popup__title">批量添加无效工时</view>
      <view class="form-row" @click="showBatchInvalidTypePicker = true">
        <text class="form-label">无效类型</text>
        <text class="form-value" :class="{ placeholder: !batchInvalidType }">
          {{ batchInvalidTypeLabel || '请选择' }}
        </text>
        <wd-icon name="arrow-right" size="16px" color="#c0c4cc" />
      </view>
      <view class="form-row" @click="openBatchStartPicker">
        <text class="form-label">开始时间</text>
        <text class="form-value" :class="{ placeholder: !batchStartTime }">
          {{ batchStartTime ? formatDateTime(batchStartTime) : '请选择' }}
        </text>
        <wd-icon name="arrow-right" size="16px" color="#c0c4cc" />
      </view>
      <view class="form-row" @click="openBatchEndPicker">
        <text class="form-label">结束时间</text>
        <text class="form-value" :class="{ placeholder: !batchEndTime }">
          {{ batchEndTime ? formatDateTime(batchEndTime) : '请选择' }}
        </text>
        <wd-icon name="arrow-right" size="16px" color="#c0c4cc" />
      </view>
      <view class="form-row" @click="openBatchGroupPicker">
        <text class="form-label">组别</text>
        <text class="form-value" :class="{ placeholder: !batchGroupName }">
          {{
            batchInvalidLoading
              ? '加载中...'
              : (batchGroupLabel || (batchGroupOptions.length ? '请选择组别' : '暂无组别'))
          }}
        </text>
        <wd-icon name="arrow-right" size="16px" color="#c0c4cc" />
      </view>
      <view class="form-row">
        <text class="form-label">人员</text>
        <view class="form-value batch-user-value" @click="openBatchUserPicker">
          <text :class="batchUserCodes.length ? 'cell-value' : 'cell-placeholder'">
            {{
              batchUserLabel
                || (!batchGroupName
                  ? '请先选择组别'
                  : (batchRosterOptions.length ? '请多选人员' : '该组暂无人员'))
            }}
          </text>
          <wd-icon name="arrow-right" size="16px" color="#c0c4cc" />
        </view>
        <text
          class="batch-select-all"
          :class="{ 'is-disabled': !batchGroupName || !batchRosterOptions.length || batchInvalidLoading }"
          @click.stop="toggleBatchSelectAll"
        >
          {{ batchAllSelected ? '取消全选' : '全选' }}
        </text>
      </view>
      <view class="batch-popup__actions">
        <wd-button plain block @click="closeBatchInvalid">取消</wd-button>
        <wd-button block type="primary" :loading="batchInvalidLoading" @click="confirmBatchInvalid">
          确定添加
        </wd-button>
      </view>
    </view>
  </wd-popup>

  <view class="page-wrap" :class="{ 'page-wrap--hours': isHoursTab }">
    <view class="context-card context-card--with-shortcuts">
      <view class="context-info">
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
        <text class="context-tip">{{ contextTip }}</text>
      </view>
      <view class="shortcut-grid">
        <view
          v-for="item in shortcutItems"
          :key="item.key"
          class="shortcut-item"
          :class="{ 'is-disabled': item.disabled }"
          @click="handleShortcutClick(item)"
        >
          <view class="shortcut-icon" :style="{ background: `${item.color}22` }">
            <wd-icon :name="item.icon" :color="item.disabled ? '#c0c4cc' : item.color" size="22px" />
          </view>
          <text class="shortcut-label">{{ item.label }}</text>
        </view>
      </view>
    </view>

    <wd-tabs v-model="currentTab">
      <wd-tab title="操作记录">
        <view class="form-card">
          <view class="form-title">新增操作</view>
          <view class="op-rule-box">
            <view class="op-rule-head" @click="opRuleOpen = !opRuleOpen">
              <text class="op-rule-title">操作顺序规则</text>
              <text class="op-rule-hint">{{ allowedOpHint }}</text>
              <text class="op-rule-toggle">{{ opRuleOpen ? '收起' : '查看' }}</text>
              <wd-icon :name="opRuleOpen ? 'arrow-up' : 'arrow-down'" size="16px" color="#909399" />
            </view>
            <view v-if="opRuleOpen" class="op-rule-body">
              <text
                v-for="(rule, idx) in OP_ORDER_RULES"
                :key="idx"
                class="op-rule-item"
              >
                {{ idx + 1 }}. {{ rule }}
              </text>
            </view>
          </view>
          <view class="form-main">
            <view class="form-fields">
          <view class="form-row form-row-radio">
            <text class="form-label">操作类型</text>
            <wd-radio-group v-model="opForm.opType" type="button">
              <wd-radio
                v-for="item in OP_TYPE_OPTIONS"
                :key="item.value"
                :value="item.value"
                :disabled="!isOpTypeAllowed(item.value)"
              >
                {{ item.label }}
              </wd-radio>
            </wd-radio-group>
          </view>
          <view
            v-if="opForm.opType === OP_TYPE_PAUSE"
            class="form-row form-row-radio"
          >
            <text class="form-label">暂停原因</text>
            <wd-radio-group v-model="opForm.reasonType" type="button">
              <wd-radio
                v-for="item in pauseReasonOptions"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </wd-radio>
            </wd-radio-group>
          </view>
          <view
            v-if="opForm.opType === OP_TYPE_ENTER || opForm.opType === OP_TYPE_EXIT"
            class="form-row"
          >
            <text class="form-label">暂停原因</text>
            <text class="form-value">
              {{ autoReasonLabel }}
              <text class="form-value-tip">（自动）</text>
            </text>
          </view>
          <!-- 旧排版：带入分组用选择器弹出多选（保留以便回退）
          <view
            v-if="opForm.opType === OP_TYPE_ENTER"
            class="form-row"
            @click="openGroupPicker"
          >
            <text class="form-label">带入分组</text>
            <text class="form-value" :class="{ placeholder: !selectedEnterGroups.length }">
              {{
                enterGroupLoading
                  ? '加载中...'
                  : (enterGroupLabel || (enterGroupOptions.length ? '请多选分组' : '暂无分组'))
              }}
            </text>
            <wd-icon name="arrow-right" size="16px" color="#c0c4cc" />
          </view>
          -->

          <!-- 新排版：带入分组用 checkbox 按钮多选（样式对齐操作类型） -->
          <view
            v-if="opForm.opType === OP_TYPE_ENTER"
            class="form-row form-row-radio"
          >
            <text class="form-label">带入分组</text>
            <text v-if="enterGroupLoading" class="form-value placeholder">加载中...</text>
            <text v-else-if="!enterGroupOptions.length" class="form-value placeholder">暂无分组</text>
            <wd-checkbox-group
              v-else
              v-model="groupPickerValue"
              type="button"
            >
              <wd-checkbox
                v-for="item in enterGroupOptions"
                :key="String(item.value)"
                :name="String(item.value)"
              >
                {{ item.label }}
              </wd-checkbox>
            </wd-checkbox-group>
          </view>

          <!-- 旧排版：按分组 tab 展示工段 + 人员（保留以便回退）
          <view v-if="opForm.opType === OP_TYPE_ENTER && selectedEnterGroups.length" class="op-group-panel">
            <wd-tabs v-model="enterGroupTabIndex">
              <wd-tab
                v-for="key in selectedEnterGroups"
                :key="key"
                :title="enterGroupTabTitle(key)"
              >
                <view />
              </wd-tab>
            </wd-tabs>
            <view class="form-row" @click="openEnterSectionPicker(activeEnterGroup)">
              <text class="form-label">工段</text>
              <text class="form-value" :class="{ placeholder: !activeEnterSectionLabel }">
                {{ activeEnterSectionLabel || '请选择' }}
              </text>
              <wd-icon name="arrow-right" size="16px" color="#c0c4cc" />
            </view>
            <view class="op-person-head">
              <text class="op-person-title">人员（点选，默认全选）</text>
              <text
                class="batch-select-all"
                :class="{ 'is-disabled': !activeEnterPersons.length }"
                @click="toggleEnterSelectAll"
              >
                {{ activeEnterAllSelected ? '取消全选' : '全选' }}
              </text>
            </view>
            <view v-if="!activeEnterPersons.length" class="op-person-empty">
              该组暂无人员
            </view>
            <view v-else class="op-person-chips">
              <view
                v-for="person in activeEnterPersons"
                :key="person.value"
                class="op-person-chip"
                :class="{ 'is-selected': isEnterPersonSelected(String(person.value)) }"
                @click="toggleEnterPerson(String(person.value))"
              >
                {{ person.nickName || person.label || person.value }}
              </view>
            </view>
          </view>
          -->

          <!-- 新排版：选中分组后直接带出人员（默认全选），不再按 tab 切换 -->
          <view v-if="opForm.opType === OP_TYPE_ENTER && selectedEnterGroups.length" class="op-group-panel">
            <view class="op-person-head">
              <text class="op-person-title">人员（点选，默认全选；可只带个别人，记备线无效工时）</text>
              <text
                class="batch-select-all"
                :class="{ 'is-disabled': !allEnterPersons.length }"
                @click="toggleAllEnterSelectAll"
              >
                {{ allEnterAllSelected ? '取消全选' : '全选' }}
              </text>
            </view>
            <view v-if="!allEnterPersons.length" class="op-person-empty">
              所选分组暂无人员
            </view>
            <view v-else class="op-person-chips">
              <view
                v-for="person in allEnterPersons"
                :key="person.value"
                class="op-person-chip"
                :class="{ 'is-selected': isAllEnterPersonSelected(String(person.value)) }"
                @click="toggleAllEnterPerson(String(person.value))"
              >
                {{ person.nickName || person.label || person.value }}
              </view>
            </view>
          </view>

          <!-- 开线：已进站人员收口备线；可再带入当时才到的分组人员，直接开始有效工时 -->
          <view
            v-if="opForm.opType === OP_TYPE_OPEN"
            class="op-group-panel"
          >
            <view class="op-person-head">
              <text class="op-person-title">
                已进站人员（备线无效工时，开线后开始有效工时，共 {{ openPersonOptions.length }} 人）
              </text>
            </view>
            <view v-if="!openPersonOptions.length" class="op-person-empty">
              当前没有已进站人员，可在下方选择到岗人员后开线
            </view>
            <view v-else class="op-person-chips">
              <view
                v-for="person in openPersonOptions"
                :key="person.value"
                class="op-person-chip is-selected"
              >
                {{ person.nickName || person.label || person.value }}
              </view>
            </view>
          </view>
          <view
            v-if="opForm.opType === OP_TYPE_OPEN"
            class="form-row form-row-radio"
          >
            <text class="form-label open-group-label">带入分组<text class="form-value-tip">（可选）</text></text>
            <text v-if="enterGroupLoading" class="form-value placeholder">加载中...</text>
            <text v-else-if="!enterGroupOptions.length" class="form-value placeholder">暂无分组</text>
            <wd-checkbox-group
              v-else
              v-model="groupPickerValue"
              type="button"
            >
              <wd-checkbox
                v-for="item in enterGroupOptions"
                :key="`open-${item.value}`"
                :name="String(item.value)"
              >
                {{ item.label }}
              </wd-checkbox>
            </wd-checkbox-group>
          </view>
          <view v-if="opForm.opType === OP_TYPE_OPEN && selectedEnterGroups.length" class="op-group-panel">
            <view class="op-person-head">
              <text class="op-person-title">到岗人员（点选，默认全选；直接开始有效工时，不记备线）</text>
              <text
                class="batch-select-all"
                :class="{ 'is-disabled': !openExtraPersons.length }"
                @click="toggleOpenExtraSelectAll"
              >
                {{ openExtraAllSelected ? '取消全选' : '全选' }}
              </text>
            </view>
            <view v-if="!openExtraPersons.length" class="op-person-empty">
              所选人员已在备线，开线后会开始有效工时
            </view>
            <view v-else class="op-person-chips">
              <view
                v-for="person in openExtraPersons"
                :key="person.value"
                class="op-person-chip"
                :class="{ 'is-selected': isAllEnterPersonSelected(String(person.value)) }"
                @click="toggleAllEnterPerson(String(person.value))"
              >
                {{ person.nickName || person.label || person.value }}
              </view>
            </view>
          </view>

          <!-- 出站(停)：默认全选未下线人员，反选留下的人做清线 -->
          <view
            v-if="opForm.opType === OP_TYPE_EXIT"
            class="op-group-panel"
          >
            <view class="op-person-head">
              <text class="op-person-title">
                未下线人员（勾选下工，反选留下做清线，共 {{ openPersonOptions.length }} 人）
              </text>
              <text
                class="batch-select-all"
                :class="{ 'is-disabled': !openPersonOptions.length }"
                @click="toggleOpSelectAll"
              >
                {{ opPersonAllSelected ? '取消全选' : '全选' }}
              </text>
            </view>
            <view v-if="!openPersonOptions.length" class="op-person-empty">
              当前没有未下线人员
            </view>
            <view v-else class="op-person-chips">
              <view
                v-for="person in openPersonOptions"
                :key="person.value"
                class="op-person-chip"
                :class="{ 'is-selected': isOpPersonSelected(String(person.value)) }"
                @click="toggleOpPerson(String(person.value))"
              >
                {{ person.nickName || person.label || person.value }}
              </view>
            </view>
          </view>

          <!-- 清线(结束)：收口留下人员的清线无效段 -->
          <view
            v-if="opForm.opType === OP_TYPE_CLEAN"
            class="op-group-panel"
          >
            <view class="op-person-head">
              <text class="op-person-title">
                清线人员（保存即结束清线并记无效工时，共 {{ cleanStayPersonOptions.length }} 人）
              </text>
            </view>
            <view v-if="!cleanStayPersonOptions.length" class="op-person-empty">
              没有留下清线的人员，清线只结束流程
            </view>
            <view v-else class="op-person-chips">
              <view
                v-for="person in cleanStayPersonOptions"
                :key="person.value"
                class="op-person-chip is-selected"
              >
                {{ person.nickName || person.label || person.value }}
              </view>
            </view>
          </view>

          <!-- 结单：只做标记，不改工时 -->
          <view
            v-if="opForm.opType === OP_TYPE_CLOSE"
            class="op-group-panel"
          >
            <view class="op-person-empty">
              结单只做标记，不改工时
            </view>
          </view>

          <!-- 暂停/继续：选择人员（仅姓名） -->
          <view
            v-if="opForm.opType === OP_TYPE_PAUSE || opForm.opType === OP_TYPE_RESUME"
            class="op-group-panel"
          >
            <!-- 继续：先选工段，再扫脸/扫码/手动补充到人员选项 -->
            <template v-if="opForm.opType === OP_TYPE_RESUME">
              <view class="form-row" @click="openResumeSectionPicker">
                <text class="form-label">补充工段</text>
                <text class="form-value" :class="{ placeholder: !resumeSectionLabel }">
                  {{ resumeSectionLabel || '补充人员前请先选择' }}
                </text>
                <wd-icon name="arrow-right" size="16px" color="#c0c4cc" />
              </view>
              <view class="face-actions resume-extra-actions">
                <view
                  class="face-action"
                  :class="{ 'is-busy': scanning || opBtnLoading }"
                  @click="scanFace('resume')"
                >
                  <text class="ali-icon ali-renlianshibie face-action__icon" />
                  <view class="face-action__texts">
                    <text class="face-action__label">扫脸</text>
                    <text class="face-action__sub">补充人员</text>
                  </view>
                </view>
                <view
                  class="face-action face-action--labor"
                  :class="{ 'is-busy': scanning || opBtnLoading }"
                  @click="scanLaborBadge('resume')"
                >
                  <text class="ali-icon ali-renlianshibie1 face-action__icon" />
                  <view class="face-action__texts">
                    <text class="face-action__label">扫码</text>
                    <text class="face-action__sub">劳务工牌</text>
                  </view>
                </view>
                <view
                  class="face-action face-action--batch"
                  :class="{ 'is-busy': scanning || opBtnLoading }"
                  @click="openResumeManualAdd"
                >
                  <wd-icon name="add-circle" size="28px" class="face-action__icon" />
                  <view class="face-action__texts">
                    <text class="face-action__label">手动添加</text>
                    <text class="face-action__sub">选工号</text>
                  </view>
                </view>
              </view>
            </template>
            <view class="op-person-head">
              <text class="op-person-title">
                {{ opForm.opType === OP_TYPE_RESUME ? '可继续人员' : '未下工人员' }}
                （点选，默认全选）
              </text>
              <text
                class="batch-select-all"
                :class="{ 'is-disabled': !opPersonOptions.length }"
                @click="toggleOpSelectAll"
              >
                {{ opPersonAllSelected ? '取消全选' : '全选' }}
              </text>
            </view>
            <view v-if="!opPersonOptions.length" class="op-person-empty">
              {{ opForm.opType === OP_TYPE_RESUME ? '没有可继续的人员，可通过扫脸/扫码/手动添加补充' : '当前没有未下工人员' }}
            </view>
            <view v-else class="op-person-chips">
              <view
                v-for="person in opPersonOptions"
                :key="person.value"
                class="op-person-chip"
                :class="{ 'is-selected': isOpPersonSelected(String(person.value)) }"
                @click="toggleOpPerson(String(person.value))"
              >
                {{ person.nickName || person.label || person.value }}
              </view>
            </view>
          </view>

          <view class="form-row form-row-input">
            <text class="form-label">备注</text>
            <wd-input v-model="opForm.remark" placeholder="选填" no-border />
          </view>
            </view>
            <view class="form-save">
              <wd-button
                type="primary"
                :loading="opBtnLoading"
                @click="submitOpForm"
              >
                保存
              </wd-button>
            </view>
          </view>
        </view>

        <view class="list-card">
          <view class="list-title">历史记录（按时间正序）</view>
          <view v-if="!sortedLogList.length" class="list-empty">
            暂无操作记录
          </view>
          <wd-table v-else :data="sortedLogList" :height="400">
            <wd-table-column prop="opType" label="操作类型" align="center" :width="140">
              <template #value="{ row }">
                {{ opTypeLabel(row.opType) }}
              </template>
            </wd-table-column>
            <wd-table-column prop="reasonType" label="暂停原因" align="center" :width="120">
              <template #value="{ row }">
                {{ showReasonInLog(row.opType) ? reasonTypeLabel(row.reasonType) : '-' }}
              </template>
            </wd-table-column>
            <wd-table-column prop="nickNames" label="人员名单" :width="180">
              <template #value="{ row }">
                {{ row.nickNames || '-' }}
              </template>
            </wd-table-column>
            <wd-table-column prop="createBy" label="操作人" align="center" :width="120">
              <template #value="{ row }">
                {{ row.createBy || '-' }}
              </template>
            </wd-table-column>
            <wd-table-column prop="remark" label="备注" :width="160">
              <template #value="{ row }">
                {{ row.remark || '-' }}
              </template>
            </wd-table-column>
            <wd-table-column prop="createTime" label="时间" align="center" :width="200">
              <template #value="{ row }">
                {{ formatDateTime(row.createTime, '-') }}
              </template>
            </wd-table-column>
          </wd-table>
        </view>
      </wd-tab>
      <wd-tab title="人员">
        <view class="face-actions">
          <view
            class="face-action face-action--batch"
            :class="{ 'is-busy': scanning || btnLoading }"
            @click="openBatchInvalid"
          >
            <wd-icon name="add-circle" size="28px" class="face-action__icon" />
            <view class="face-action__texts">
              <text class="face-action__label">批量添加</text>
              <text class="face-action__sub">班次默认名单 · 无效工时</text>
            </view>
          </view>
        </view>
        <view class="person-table">
          <view class="person-head">
            <view class="col col-op" @click="openAddPersonHours">
              <view class="icon-btn icon-btn-add">
                <wd-icon name="plus" color="#1d4ed8" size="22px" />
              </view>
            </view>
            <text class="col col-seq">序号</text>
            <text class="col col-code">工号</text>
            <text class="col col-name">姓名</text>
            <view class="col col-segments person-segments-head">
              <text class="seg-col seg-op">操作</text>
              <text class="seg-col seg-type">类型</text>
              <text class="seg-col seg-time">开始</text>
              <text class="seg-col seg-time">结束</text>
              <text class="seg-col seg-hours">时长(h)</text>
              <text class="seg-col seg-section">工段</text>
              <text class="seg-col seg-invalid">暂停原因</text>
              <text class="seg-col seg-remark">备注</text>
            </view>
            <text class="col col-total">合计(h)</text>
          </view>
          <view v-if="!personHoursView.length" class="hours-empty">
            暂无工时，点击左上角「+」添加
          </view>
          <view
            v-for="(group, gIndex) in personHoursView"
            :key="group.userCode"
            class="person-group"
          >
            <view class="col col-op person-meta" @click="addSegForPerson(group)">
              <view class="icon-btn icon-btn-add">
                <wd-icon name="plus" color="#1d4ed8" size="20px" />
              </view>
            </view>
            <text class="col col-seq person-meta">{{ gIndex + 1 }}</text>
            <text class="col col-code person-meta">{{ group.userCode }}</text>
            <text class="col col-name person-meta">{{ group.nickName || '-' }}</text>
            <view class="col col-segments">
              <view
                v-for="(row, rIndex) in group.rows"
                :key="`${row.id || 'new'}-${rIndex}`"
                class="person-seg-row"
              >
                <view class="seg-col seg-op" @click="removeRow(row)">
                  <view class="icon-btn icon-btn-del">
                    <wd-icon name="delete" color="#cf1322" size="18px" />
                  </view>
                </view>
                <view class="seg-col seg-type is-readonly" :class="hoursTypeClass(row)">
                  <text class="type-tag">{{ hoursTypeLabel(row) }}</text>
                </view>
                <view class="seg-col seg-time" @click="openTimePicker(row, 'startTime')">
                  <text :class="row.startTime ? 'cell-value' : 'cell-placeholder'">
                    {{ formatDateTime(row.startTime, '-') }}
                  </text>
                </view>
                <view class="seg-col seg-time" @click="openTimePicker(row, 'endTime')">
                  <text :class="row.endTime ? 'cell-value' : 'cell-placeholder'">
                    {{ formatDateTime(row.endTime, '-') }}
                  </text>
                </view>
                <text class="seg-col seg-hours">{{ hoursText(row) }}</text>
                <view
                  v-if="isValidTypeRow(row)"
                  class="seg-col seg-section"
                  @click="openSectionPicker(row)"
                >
                  <text :class="row.section ? 'cell-value' : 'cell-placeholder'">
                    {{ sectionLabel(row.section) || '请选择' }}
                  </text>
                </view>
                <text v-else class="seg-col seg-section">-</text>
                <view
                  v-if="isInvalidTypeRow(row)"
                  class="seg-col seg-invalid"
                  :style="{ color: invalidTypeColor(row.invalidType) }"
                  @click="openInvalidTypePicker(row)"
                >
                  <text :class="row.invalidType ? 'cell-value' : 'cell-placeholder'">
                    {{ invalidTypeLabel(row.invalidType) || '请选择' }}
                  </text>
                </view>
                <view
                  v-else-if="isRestTypeRow(row)"
                  class="seg-col seg-invalid is-readonly"
                  :style="{ color: invalidTypeColor(row.invalidType) }"
                >
                  <text>{{ restTypeLabel(row.invalidType) || '-' }}</text>
                </view>
                <text v-else class="seg-col seg-invalid is-readonly">-</text>
                <view class="seg-col seg-remark">
                  <wd-input v-model="row.remark" placeholder="选填" no-border />
                </view>
              </view>
            </view>
            <text class="col col-total person-meta person-total">{{ group.totalText }}</text>
          </view>
        </view>
      </wd-tab>
    </wd-tabs>
  </view>

  <view v-if="isHoursTab" class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submitHours">
      保存
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.page-wrap {
  padding: 20rpx 24rpx 40rpx;
  color: #303133;
}

.page-wrap--hours {
  padding-bottom: 180rpx;
}

.context-card,
.form-card,
.list-card {
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: #ffffff;
  margin-bottom: 16rpx;
}

.context-card--with-shortcuts {
  display: flex;
  align-items: stretch;
  gap: 20rpx;
}

.context-info {
  flex: 0 1 42%;
  min-width: 360rpx;
  padding: 14rpx 18rpx;
  border-radius: 12rpx;
  background: #f3f6ff;
  border: 1rpx solid #e0e7ff;
}

.context-tip {
  display: block;
  margin-top: 10rpx;
  padding-left: 4rpx;
  font-size: 22rpx;
  line-height: 1.4;
  color: #8492a6;
}

.shortcut-grid {
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  align-content: center;
  margin: -6rpx;
}

.shortcut-item {
  width: 20%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  padding: 10rpx 6rpx;
}

.shortcut-item.is-disabled {
  opacity: 0.45;
}

.shortcut-icon {
  width: 64rpx;
  height: 64rpx;
  border-radius: 14rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

.shortcut-label {
  font-size: 22rpx;
  color: #606266;
  text-align: center;
  line-height: 1.2;
  white-space: nowrap;
}

.context-row,
.form-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 6rpx 0;
}

.form-row {
  padding: 10rpx 0;
}

.context-label {
  width: 120rpx;
  color: #606266;
  font-size: 26rpx;
}

.form-label {
  width: 140rpx;
  color: #606266;
  font-size: 26rpx;
  flex-shrink: 0;
}

.context-value,
.form-value {
  flex: 1;
  color: #303133;
  font-size: 28rpx;
  font-weight: 500;
}

.form-value.placeholder {
  color: #c0c4cc;
  font-weight: 400;
}

.form-value-tip {
  color: #909399;
  font-size: 24rpx;
  font-weight: 400;
  margin-left: 8rpx;
}

.open-group-label {
  width: auto;
}

.form-row.disabled {
  opacity: 0.55;
}

.form-row-input {
  margin-bottom: 12rpx;
}

.form-row-radio {
  align-items: flex-start;
  /* 仅放开按钮最大宽度，避免长文案省略；不要改 overflow，否则选中角标会错位 */
  --wot-radio-button-max-width: none;

  .form-label {
    padding-top: 12rpx;
  }

  :deep(.wd-radio-group),
  :deep(.wd-checkbox-group) {
    flex: 1;
    flex-wrap: wrap;
  }
}

.form-title {
  font-size: 30rpx;
  font-weight: 600;
  margin-bottom: 12rpx;
}

.form-main {
  display: flex;
  align-items: stretch;
  gap: 24rpx;
}

.form-fields {
  flex: 1;
  min-width: 0;
}

.form-save {
  flex: 0 0 160rpx;
  width: 160rpx;
  display: flex;
  align-items: stretch;
  padding: 0;
}

.form-save :deep(.wd-button) {
  flex: 1;
  align-self: stretch;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 88rpx;
  margin: 0;
  padding: 0 16rpx;
  font-size: 30rpx;
  font-weight: 600;
  line-height: 1.2;
  border-radius: 12rpx;
}

.list-title {
  font-size: 28rpx;
  font-weight: 600;
  margin-bottom: 8rpx;
}

.op-rule-box {
  margin-bottom: 16rpx;
  padding: 12rpx 16rpx;
  border-radius: 10rpx;
  background: #f5f7fa;
}

.op-rule-head {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.op-rule-title {
  flex-shrink: 0;
  font-size: 24rpx;
  font-weight: 600;
  color: #606266;
}

.op-rule-toggle {
  flex-shrink: 0;
  font-size: 24rpx;
  color: #1d4ed8;
}

.op-rule-item {
  display: block;
  font-size: 22rpx;
  line-height: 1.55;
  color: #909399;
}

.op-rule-body {
  margin-top: 8rpx;
}

.op-rule-hint {
  flex: 1;
  min-width: 0;
  font-size: 24rpx;
  font-weight: 600;
  color: #1d4ed8;
}

.list-empty {
  padding: 40rpx 0;
  text-align: center;
  color: #909399;
  font-size: 26rpx;
}

.face-actions {
  display: flex;
  gap: 16rpx;
  margin-bottom: 16rpx;
}

.face-action {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  min-height: 108rpx;
  padding: 12rpx 8rpx;
  border-radius: 12rpx;
  background: #ecf5ff;
  color: #1d4ed8;
}

.face-action--labor {
  background: #fff7e6;
  color: #d46b08;
}

.resume-extra-actions {
  margin: 8rpx 0 16rpx;
}

.face-action.is-busy {
  opacity: 0.6;
}

.face-action__icon {
  font-size: 40rpx;
}

.face-action__texts {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4rpx;
}

.face-action__label {
  font-size: 28rpx;
  font-weight: 600;
}

.face-action__sub {
  font-size: 22rpx;
  font-weight: 400;
  opacity: 0.85;
}

.person-table {
  overflow-x: auto;
  background: #ffffff;
  border-radius: 12rpx;
}

.person-head,
.person-group {
  display: flex;
  align-items: stretch;
  min-width: 2100rpx;
  border-bottom: 1px solid #ebeef5;
}

.person-head {
  background: #f5f7fa;
  font-size: 26rpx;
  color: #303133;
  font-weight: 600;
  align-items: center;
}

.person-group {
  min-height: 88rpx;
  font-size: 26rpx;
  color: #303133;
}

.hours-empty {
  padding: 48rpx 0;
  text-align: center;
  color: #606266;
  font-size: 26rpx;
}

.person-meta {
  display: flex;
  align-items: center;
  justify-content: center;
}

.person-total {
  color: #1d4ed8;
  font-weight: 600;
}

.col-segments {
  flex: 1;
  min-width: 1500rpx;
  padding: 0;
}

.person-segments-head {
  display: flex;
  align-items: center;
}

.person-seg-row {
  display: flex;
  align-items: center;
  min-height: 72rpx;
  border-bottom: 1px solid #ebeef5;
}

.person-seg-row:last-child {
  border-bottom: none;
}

.seg-col {
  padding: 12rpx 8rpx;
  text-align: center;
  box-sizing: border-box;
}

.seg-op {
  width: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-left: 4rpx;
  padding-right: 4rpx;
}

.seg-type {
  width: 100rpx;
  font-weight: 600;
}

.seg-type.is-readonly,
.seg-invalid.is-readonly {
  pointer-events: none;
}

.type-tag {
  display: inline-block;
  padding: 2rpx 12rpx;
  border-radius: 8rpx;
  font-size: 24rpx;
  font-weight: 600;
  line-height: 1.4;
}

.type-valid .type-tag {
  color: #15803d;
  background: #dcfce7;
}

.type-rest .type-tag {
  color: #0f766e;
  background: #ccfbf1;
}

.type-invalid .type-tag {
  color: #b91c1c;
  background: #fee2e2;
}

.seg-time {
  width: 280rpx;
}

.seg-hours {
  width: 120rpx;
}

.seg-section {
  width: 120rpx;
}

.seg-invalid {
  width: 160rpx;
  font-weight: 600;
}

.seg-invalid.is-readonly {
  font-weight: 600;
}

.seg-remark {
  width: 220rpx;
  padding-left: 4rpx;
  padding-right: 4rpx;

  :deep(.wd-input) {
    background: transparent;
  }

  :deep(.wd-input__inner),
  :deep(input) {
    text-align: center;
    font-size: 24rpx;
  }
}

.col-total {
  width: 120rpx;
}

.col {
  padding: 12rpx 8rpx;
  text-align: center;
  box-sizing: border-box;
  color: inherit;
}

.col-op {
  width: 80rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48rpx;
  height: 48rpx;
  border-radius: 8rpx;
}

.icon-btn-add {
  background: #ecf5ff;
  color: #1d4ed8;
}

.icon-btn-del {
  background: #fff1f0;
  color: #cf1322;
}

.col-seq {
  width: 80rpx;
}

.col-code {
  width: 200rpx;
}

.col-name {
  width: 140rpx;
}

.cell-value {
  color: #1d4ed8;
}

.cell-placeholder {
  color: #909399;
}

.bottom-btn {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16rpx 24rpx 32rpx;
  background: #ffffff;
  z-index: 10;
}

.face-actions {
  flex-wrap: wrap;
}

.face-action--batch {
  background: #f0f9eb;
  color: #389e0d;
  min-width: 220rpx;
}

.batch-popup {
  padding: 24rpx 32rpx 40rpx;
  background: #ffffff;
}

.batch-popup__title {
  font-size: 30rpx;
  font-weight: 600;
  text-align: center;
  margin-bottom: 16rpx;
  color: #303133;
}

.batch-popup__actions {
  display: flex;
  gap: 16rpx;
  margin-top: 24rpx;
}

.batch-user-value {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8rpx;
  min-width: 0;
}

.batch-select-all {
  flex-shrink: 0;
  padding: 8rpx 12rpx;
  color: #1d4ed8;
  font-size: 26rpx;
}

.batch-select-all.is-disabled {
  color: #c0c4cc;
}

.op-group-panel {
  margin: 8rpx 0 16rpx;
  padding: 12rpx 0 4rpx;
  border-top: 1px solid #ebeef5;
}

.op-person-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 8rpx 0;
}

.op-person-title {
  flex: 1;
  font-size: 26rpx;
  color: #606266;
  font-weight: 500;
}

.op-person-empty {
  padding: 24rpx 0;
  text-align: center;
  color: #909399;
  font-size: 26rpx;
}

.op-person-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
  padding: 4rpx 0 12rpx;
}

.op-person-chip {
  padding: 10rpx 22rpx;
  border-radius: 999rpx;
  border: 1px solid #dcdfe6;
  background: #f5f7fa;
  color: #606266;
  font-size: 26rpx;
  line-height: 1.2;
}

.op-person-chip.is-selected {
  border-color: #1d4ed8;
  background: #ecf5ff;
  color: #1d4ed8;
  font-weight: 600;
}
</style>
