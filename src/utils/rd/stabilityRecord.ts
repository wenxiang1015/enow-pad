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

export const fillGroupColumnOk = (
  group: StabilityRecordGroup | null | undefined,
  colIndex: number | null,
) => {
  if (colIndex === null || !group?.array)
    return
  const recordUser = getCurrentRecordUser()
  const recordTime = formatRecordTime()
  for (const item of group.array) {
    const cell = ensureCell(item, colIndex)
    cell.value = 'OK'
    stampCellMeta(cell, recordUser, recordTime)
  }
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
