import type {
  StabilityCell,
  StabilityColItem,
  StabilityRecordGroup,
  StabilityTestItem,
} from '@/types/rd/stability'
import dayjs from 'dayjs'
import { useAuthStore } from '@/store/authStore'

export const formatRecordTime = (date: Date = new Date()) =>
  dayjs(date).format('YYYY-MM-DD HH:mm:ss')

export const getCurrentRecordUser = (): string => {
  try {
    const { user } = useAuthStore()
    return user?.nickName || user?.userName || ''
  }
  catch {
    return ''
  }
}

export const stampCellMeta = (cell: StabilityCell, recordUser?: string, recordTime?: string) => {
  cell.recordUser = (recordUser ?? getCurrentRecordUser()) || null
  cell.recordTime = recordTime ?? formatRecordTime()
}

export const clearCellMeta = (cell: StabilityCell) => {
  cell.recordUser = null
  cell.recordTime = null
}

export const parseJsonArray = <T>(raw?: string | null): T[] => {
  if (!raw)
    return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as T[] : []
  }
  catch {
    return []
  }
}

export interface StabilityDuration {
  unit: 'day' | 'cycle'
  n: number
}

/** 解析列标签或检测周期（1天/2周/3月/3个循环/1cycle）为可比较时长 */
export const parseStabilityDuration = (text?: string | null): StabilityDuration | null => {
  if (text == null || text === '')
    return null
  const s = String(text).replace(/\s+/g, '')
  const cycle = s.match(/(\d+)(cycle|个循环)/i) || s.match(/(\d+)循环/)
  if (cycle)
    return { unit: 'cycle', n: Number(cycle[1]) }
  const month = s.match(/(\d+)(个月|月)/)
  if (month)
    return { unit: 'day', n: Number(month[1]) * 30 }
  const week = s.match(/(\d+)(周|星期)/)
  if (week)
    return { unit: 'day', n: Number(week[1]) * 7 }
  const day = s.match(/(\d+)(天|日)/)
  if (day)
    return { unit: 'day', n: Number(day[1]) }
  return null
}

export const isColumnBeyondPeriod = (colLabel?: string | null, period?: string | null): boolean => {
  const col = parseStabilityDuration(colLabel)
  const row = parseStabilityDuration(period)
  if (!col || !row || col.unit !== row.unit)
    return false
  return col.n > row.n
}

export const fillValueForPeriod = (colLabel?: string | null, period?: string | null) =>
  isColumnBeyondPeriod(colLabel, period) ? '/' : 'OK'

const SKIP_FILL_OK_LABELS = new Set(['PH', '粘度/硬度'])

/** PH、粘度/硬度 需要人工数值，批量填 OK 时保持空白 */
export const shouldSkipFillOk = (label?: string | null) => {
  const text = String(label || '').replace(/\s+/g, '')
  return SKIP_FILL_OK_LABELS.has(text) || SKIP_FILL_OK_LABELS.has(text.toUpperCase())
}

/** 将检测日期列标签（如 1天、2周、3月）转为相对开始日期的天数偏移 */
export const parseColLabelOffsetDays = (label?: string | null): number | null => {
  const text = (label || '').trim()
  if (!text)
    return null

  const dayMatch = text.match(/^(\d+)天$/)
  if (dayMatch)
    return Number(dayMatch[1])

  const weekMatch = text.match(/^(\d+)周$/)
  if (weekMatch)
    return Number(weekMatch[1]) * 7

  const monthMatch = text.match(/^(\d+)月$/)
  if (monthMatch)
    return Number(monthMatch[1]) * 30

  return null
}

/** 根据开始日期，选中离参考日期最近的检测日期列 */
export const findClosestColIndex = (
  colArray: StabilityColItem[],
  startTime?: string | null,
  referenceDate: Date = new Date(),
): number => {
  if (!colArray.length)
    return 0

  const start = dayjs(startTime)
  if (!start.isValid())
    return 0

  const today = dayjs(referenceDate).startOf('day')
  let bestIndex = 0
  let bestDiff = Number.POSITIVE_INFINITY

  colArray.forEach((col, index) => {
    const offsetDays = parseColLabelOffsetDays(col.label)
    if (offsetDays === null)
      return

    const targetDate = start.startOf('day').add(offsetDays, 'day')
    const diff = Math.abs(targetDate.diff(today, 'day'))

    if (diff < bestDiff || (diff === bestDiff && index > bestIndex)) {
      bestDiff = diff
      bestIndex = index
    }
  })

  if (bestDiff === Number.POSITIVE_INFINITY)
    return 0

  return bestIndex
}

export interface StabilityScanPayload {
  id: number
}

/** 解析稳定性扫码内容：{"id":xxx} 或纯数字 id（拒绝带前后缀的脏数据） */
export const parseStabilityScanPayload = (input?: string | null): StabilityScanPayload | null => {
  if (!input)
    return null
  const trimmed = String(input).trim()
  if (!trimmed)
    return null

  const toPayload = (id: number): StabilityScanPayload | null => {
    // 拒绝过大整数，避免条码误读的超长数字被当成 id
    if (Number.isFinite(id) && Number.isInteger(id) && id > 0 && id <= Number.MAX_SAFE_INTEGER)
      return { id }
    return null
  }

  try {
    const parsed = JSON.parse(trimmed) as unknown
    if (typeof parsed === 'number')
      return toPayload(parsed)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const rawId = (parsed as { id?: number | string }).id
      if (rawId === undefined || rawId === null || rawId === '')
        return null
      // JSON 场景必须是明确的 id 字段，且数字字符串不能带小数
      if (typeof rawId === 'string' && !/^\d+$/.test(rawId.trim()))
        return null
      return toPayload(Number(rawId))
    }
  }
  catch {
    // 非 JSON
  }

  // 纯数字二维码：整段必须全是数字，避免半截/脏内容
  if (/^\d+$/.test(trimmed))
    return toPayload(Number(trimmed))

  return null
}

export const buildStabilityItemUrl = (payload: StabilityScanPayload) => {
  return `/pagesRd/stability/record?id=${payload.id}`
}

/** Normalize template/temperature strings for matching */
export const normalizeTemplate = (str?: string | null): string => {
  return (str || '')
    .replace(/<br \/>/g, '')
    .replace(/\uFF08/g, '(')
    .replace(/\uFF09/g, ')')
    .replace(/\uFF0D/g, '-')
    .replace(/\u2212/g, '-')
    .replace(/\s*/g, '')
}

export interface MatchedStabilityGroup {
  isCycle: boolean
  groupIndex: number
  group: StabilityRecordGroup
  colArray: StabilityColItem[]
  recordArray: StabilityRecordGroup[]
}

export const findGroupByTemp = (
  temp: string,
  recordArray: StabilityRecordGroup[],
  colArray: StabilityColItem[],
  cycleRecordArray: StabilityRecordGroup[],
  cycleColArray: StabilityColItem[],
): MatchedStabilityGroup | null => {
  const normalized = normalizeTemplate(temp)

  const baseIndex = recordArray.findIndex(
    g => normalizeTemplate(g.template) === normalized,
  )
  if (baseIndex >= 0) {
    return {
      isCycle: false,
      groupIndex: baseIndex,
      group: recordArray[baseIndex],
      colArray,
      recordArray,
    }
  }

  const cycleIndex = cycleRecordArray.findIndex(
    g => normalizeTemplate(g.template) === normalized,
  )
  if (cycleIndex >= 0) {
    return {
      isCycle: true,
      groupIndex: cycleIndex,
      group: cycleRecordArray[cycleIndex],
      colArray: cycleColArray,
      recordArray: cycleRecordArray,
    }
  }

  return null
}

export const ensureCell = (item: StabilityTestItem, colIndex: number): StabilityCell => {
  if (!item.array)
    item.array = []
  while (item.array.length <= colIndex)
    item.array.push({ value: null, unit: null })
  if (!item.array[colIndex])
    item.array[colIndex] = { value: null, unit: null }
  return item.array[colIndex]
}

export const getCellValue = (
  item: StabilityTestItem | null | undefined,
  colIndex: number | null,
): string => {
  if (colIndex === null || !item)
    return ''
  return ensureCell(item, colIndex).value ?? ''
}

export const getCellRecordUser = (
  item: StabilityTestItem | null | undefined,
  colIndex: number | null,
): string => {
  if (colIndex === null || !item?.array?.[colIndex])
    return ''
  return item.array[colIndex].recordUser ?? ''
}

export const getCellRecordTime = (
  item: StabilityTestItem | null | undefined,
  colIndex: number | null,
): string => {
  if (colIndex === null || !item?.array?.[colIndex])
    return ''
  return item.array[colIndex].recordTime ?? ''
}

/** 读取某一温度组在指定日期列上的填写人/时间（仅首项存储） */
export const getGroupColumnRecordMeta = (
  group: StabilityRecordGroup | null | undefined,
  colIndex: number | null,
) => {
  if (colIndex === null || !group?.array?.length)
    return { recordUser: '', recordTime: '' }

  const firstItem = group.array[0]
  return {
    recordUser: getCellRecordUser(firstItem, colIndex),
    recordTime: getCellRecordTime(firstItem, colIndex),
  }
}

/** 将组内该日期列的 meta 统一到首项，清除其余项上的重复 meta */
export const consolidateGroupColumnMeta = (
  group: StabilityRecordGroup | null | undefined,
  colIndex: number,
) => {
  if (!group?.array?.length)
    return

  let recordUser: string | null = null
  let recordTime: string | null = null
  for (const item of group.array) {
    const cell = item.array?.[colIndex]
    if (!cell)
      continue
    if (!recordUser && cell.recordUser)
      recordUser = cell.recordUser
    if (!recordTime && cell.recordTime)
      recordTime = cell.recordTime
  }

  for (let i = 0; i < group.array.length; i++) {
    const cell = ensureCell(group.array[i], colIndex)
    if (i === 0) {
      cell.recordUser = recordUser
      cell.recordTime = recordTime
    }
    else {
      cell.recordUser = null
      cell.recordTime = null
    }
  }
}

export const consolidateGroupsColumnMeta = (
  groups: StabilityRecordGroup[],
  colCount: number,
) => {
  for (const group of groups) {
    for (let colIndex = 0; colIndex < colCount; colIndex++)
      consolidateGroupColumnMeta(group, colIndex)
  }
}

const groupColumnHasValue = (
  group: StabilityRecordGroup | null | undefined,
  colIndex: number,
) => {
  if (!group?.array?.length)
    return false
  return group.array.some(item => !!getCellValue(item, colIndex))
}

/** 某一列是否已有填写内容或操作记录 */
export const groupsColumnIsFilled = (
  groups: StabilityRecordGroup[],
  colIndex: number,
): boolean => {
  for (const group of groups) {
    const meta = getGroupColumnRecordMeta(group, colIndex)
    if (meta.recordUser || meta.recordTime)
      return true
    if (groupColumnHasValue(group, colIndex))
      return true
  }
  return false
}

/**
 * 按列顺序找到第一个尚未填写的列；全部已填时返回 null。
 */
export const findNextUnfilledColIndex = (
  groups: StabilityRecordGroup[],
  colCount: number,
): number | null => {
  if (!colCount)
    return null
  for (let i = 0; i < colCount; i++) {
    if (!groupsColumnIsFilled(groups, i))
      return i
  }
  return null
}

/** 进入页面时默认选中下一未填列；全部已填则回退到最后一列 */
export const selectDefaultColIndex = (
  groups: StabilityRecordGroup[],
  colCount: number,
): number | null => {
  if (!colCount)
    return null
  return findNextUnfilledColIndex(groups, colCount) ?? (colCount - 1)
}

/** 当前列之前最近的已填写列，按时间从旧到新，默认最多 2 列 */
export const findPrevFilledColIndexes = (
  groups: StabilityRecordGroup[],
  currentIndex: number | null,
  limit = 2,
): number[] => {
  if (currentIndex == null || currentIndex <= 0 || limit <= 0)
    return []

  const indexes: number[] = []
  for (let i = currentIndex - 1; i >= 0 && indexes.length < limit; i--) {
    if (groupsColumnIsFilled(groups, i))
      indexes.push(i)
  }
  return indexes.reverse()
}

/** 当前列之前最近一次已填写的列，用作填写参考 */
export const findPrevFilledColIndex = (
  groups: StabilityRecordGroup[],
  currentIndex: number | null,
): number | null => {
  const indexes = findPrevFilledColIndexes(groups, currentIndex, 1)
  return indexes.length ? indexes[0] : null
}

/**
 * 根据开始日期与检测日期列，计算下次测试日期。
 * 优先取第一个尚未填写列对应的日期；全部已填或无法解析时返回 null。
 */
export const calcStabilityNextDate = (
  colArray: StabilityColItem[],
  startTime?: string | null,
  groups?: StabilityRecordGroup[],
): string | null => {
  if (!colArray.length || !startTime)
    return null

  const start = dayjs(startTime)
  if (!start.isValid())
    return null

  const targetIndex = groups?.length
    ? findNextUnfilledColIndex(groups, colArray.length)
    : 0

  if (targetIndex === null)
    return null

  const offsetDays = parseColLabelOffsetDays(colArray[targetIndex]?.label)
  if (offsetDays === null)
    return null

  return start.startOf('day').add(offsetDays, 'day').format('YYYY-MM-DD')
}

export const syncGroupColumnMeta = (
  group: StabilityRecordGroup | null | undefined,
  colIndex: number | null,
  recordUser?: string,
  recordTime?: string,
) => {
  if (colIndex === null || !group?.array?.length)
    return

  const user = (recordUser ?? getCurrentRecordUser()) || null
  const time = recordTime ?? formatRecordTime()
  stampCellMeta(ensureCell(group.array[0], colIndex), user, time)

  for (let i = 1; i < group.array.length; i++) {
    const cell = group.array[i]?.array?.[colIndex]
    if (cell) {
      cell.recordUser = null
      cell.recordTime = null
    }
  }
}

export const clearGroupColumnMeta = (
  group: StabilityRecordGroup | null | undefined,
  colIndex: number | null,
) => {
  if (colIndex === null || !group?.array?.length)
    return

  for (const item of group.array) {
    const cell = item.array?.[colIndex]
    if (cell)
      clearCellMeta(cell)
  }
}

export const setCellValue = (
  item: StabilityTestItem | null | undefined,
  colIndex: number | null,
  value: string | number,
) => {
  if (colIndex === null || !item)
    return
  const cell = ensureCell(item, colIndex)
  const next = value === undefined || value === null || value === ''
    ? null
    : String(value)
  cell.value = next
  if (next)
    stampCellMeta(cell)
  else
    clearCellMeta(cell)
}

export const setGroupCellValue = (
  group: StabilityRecordGroup | null | undefined,
  item: StabilityTestItem | null | undefined,
  colIndex: number | null,
  value: string | number,
) => {
  if (colIndex === null || !item)
    return

  const cell = ensureCell(item, colIndex)
  const next = value === undefined || value === null || value === ''
    ? null
    : String(value)
  cell.value = next

  if (next) {
    syncGroupColumnMeta(group, colIndex)
    return
  }

  clearCellMeta(cell)
  if (!groupColumnHasValue(group, colIndex))
    clearGroupColumnMeta(group, colIndex)
}

export const fillGroupColumnOk = (
  group: StabilityRecordGroup | null | undefined,
  colIndex: number | null,
  colLabel?: string | null,
) => {
  if (colIndex === null || !group?.array)
    return

  const value = fillValueForPeriod(colLabel, group.period)
  for (const item of group.array) {
    const cell = ensureCell(item, colIndex)
    if (!shouldSkipFillOk(item.label))
      cell.value = value
    if (item !== group.array[0]) {
      cell.recordUser = null
      cell.recordTime = null
    }
  }
  syncGroupColumnMeta(group, colIndex)
}

export const fillAllGroupsColumnOk = (
  groups: StabilityRecordGroup[],
  colIndex: number | null,
  colLabel?: string | null,
) => {
  if (colIndex === null)
    return
  for (const group of groups)
    fillGroupColumnOk(group, colIndex, colLabel)
}
