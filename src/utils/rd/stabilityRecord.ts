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
  temp: string
}

/** 解析稳定性扫码内容或 H5 入参，支持 JSON 与 id/temp 分开传参 */
export const parseStabilityScanPayload = (
  input?: string | Record<string, string | undefined> | null,
): StabilityScanPayload | null => {
  if (!input)
    return null

  if (typeof input === 'string') {
    const raw = input.trim()
    if (!raw)
      return null
    try {
      const parsed = JSON.parse(raw) as { id?: number | string, temp?: string }
      const id = Number(parsed.id)
      const temp = String(parsed.temp || '').trim()
      if (Number.isFinite(id) && id > 0 && temp)
        return { id, temp }
    }
    catch {
      return null
    }
    return null
  }

  const jsonKeys = ['scan', 'data', 'payload', 'q']
  for (const key of jsonKeys) {
    const raw = input[key]
    if (!raw)
      continue
    const parsed = parseStabilityScanPayload(decodeURIComponent(raw))
    if (parsed)
      return parsed
  }

  const id = Number(input.id)
  const temp = decodeURIComponent(String(input.temp || '')).trim()
  if (Number.isFinite(id) && id > 0 && temp)
    return { id, temp }

  return null
}

export const buildStabilityItemUrl = (payload: StabilityScanPayload) => {
  return `/pagesRd/stability/item?id=${payload.id}&temp=${encodeURIComponent(payload.temp)}`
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
) => {
  if (colIndex === null || !group?.array)
    return

  for (const item of group.array) {
    const cell = ensureCell(item, colIndex)
    cell.value = 'OK'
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
) => {
  if (colIndex === null)
    return
  for (const group of groups)
    fillGroupColumnOk(group, colIndex)
}
