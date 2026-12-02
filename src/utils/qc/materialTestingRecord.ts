import type {
  QcMaterialTestColItem,
  QcMaterialTestTmRow,
  QcMaterialTestXrxGroup,
} from '@/types/qc/materialTesting'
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

export const stampColumnMeta = (
  col: QcMaterialTestColItem | undefined,
  recordUser?: string,
  recordTime?: string,
) => {
  if (!col)
    return
  col.recordUser = (recordUser ?? getCurrentRecordUser()) || null
  col.recordTime = recordTime ?? formatRecordTime()
}

export const clearColumnMeta = (col: QcMaterialTestColItem | undefined) => {
  if (!col)
    return
  col.recordUser = null
  col.recordTime = null
}

export const getColumnRecordMeta = (
  colArray: QcMaterialTestColItem[],
  colIndex: number | null,
) => {
  if (colIndex === null)
    return { recordUser: '', recordTime: '' }
  const col = colArray[colIndex]
  return {
    recordUser: col?.recordUser || '',
    recordTime: col?.recordTime || '',
  }
}

const hasCellValue = (value: unknown): boolean => {
  if (value === undefined || value === null || value === '')
    return false
  if (Array.isArray(value))
    return value.length > 0
  return String(value).trim().length > 0
}

/** xrx: whether the selected day column still has values */
export const columnHasValueXrx = (
  dataArray: QcMaterialTestXrxGroup[],
  colIndex: number,
): boolean => {
  const key = `c${colIndex}`
  for (const group of dataArray) {
    for (const item of group.array || []) {
      if (hasCellValue(item[key]))
        return true
    }
  }
  return false
}

/** tm: whether the selected day column still has values */
export const columnHasValueTm = (
  dataArray: QcMaterialTestTmRow[],
  colIndex: number,
): boolean => {
  const key = `c${colIndex}`
  return dataArray.some(row => hasCellValue(row[key]))
}

export const syncColumnMeta = (
  colArray: QcMaterialTestColItem[],
  colIndex: number | null,
  recordUser?: string,
  recordTime?: string,
) => {
  if (colIndex === null)
    return
  stampColumnMeta(colArray[colIndex], recordUser, recordTime)
}

export const clearColumnMetaIfEmpty = (
  colArray: QcMaterialTestColItem[],
  colIndex: number | null,
  hasValue: boolean,
) => {
  if (colIndex === null || hasValue)
    return
  clearColumnMeta(colArray[colIndex])
}

/** 该时间列是否已有操作记录（含旧数据仅有单元格值的情况） */
export const columnIsOperated = (
  col: QcMaterialTestColItem | undefined,
  colIndex: number,
  hasValueAtCol: (colIndex: number) => boolean,
): boolean => {
  if (!col)
    return false
  if (col.recordUser || col.recordTime)
    return true
  return hasValueAtCol(colIndex)
}

/** 按列顺序找到第一个尚未操作的时间列；若全部已操作则回退到最后一列 */
export const findNextUnoperatedColIndex = (
  colArray: QcMaterialTestColItem[],
  hasValueAtCol: (colIndex: number) => boolean,
): number | null => {
  if (!colArray.length)
    return null
  for (let i = 0; i < colArray.length; i++) {
    if (!columnIsOperated(colArray[i], i, hasValueAtCol))
      return i
  }
  return colArray.length - 1
}

/** 当前列之前最近一次已填写的时间列，用作填写参考 */
export const findPrevOperatedColIndex = (
  colArray: QcMaterialTestColItem[],
  currentIndex: number | null,
  hasValueAtCol: (colIndex: number) => boolean,
): number | null => {
  if (currentIndex == null || currentIndex <= 0)
    return null
  for (let i = currentIndex - 1; i >= 0; i--) {
    if (columnIsOperated(colArray[i], i, hasValueAtCol))
      return i
  }
  return null
}

const PASS_VALUE = '\u5408\u683C'

export const fillXrxColumnOk = (
  dataArray: QcMaterialTestXrxGroup[],
  colIndex: number,
  obsCodes: string[],
) => {
  const key = `c${colIndex}`
  for (const group of dataArray) {
    for (const item of (group.array || []).filter(z => obsCodes.includes(String(z.code || ''))))
      item[key] = PASS_VALUE
  }
}

export const fillTmColumnOk = (
  dataArray: QcMaterialTestTmRow[],
  colIndex: number,
) => {
  const key = `c${colIndex}`
  for (const row of dataArray)
    row[key] = PASS_VALUE
}

/** 与 ruoyi-ui materialTesting/save.vue dateOptions 保持一致 */
const MATERIAL_TEST_DATE_OPTIONS: { value: number, type: string[] }[] = [
  { value: 0, type: ['xrx'] },
  { value: 1, type: ['xrx', 'tm', 'sz'] },
  { value: 2, type: ['xrx'] },
  { value: 3, type: ['tm'] },
  { value: 7, type: ['xrx', 'tm', 'sz'] },
  { value: 14, type: ['xrx', 'sz'] },
  { value: 21, type: ['xrx', 'sz'] },
  { value: 28, type: ['xrx', 'sz'] },
  { value: 56, type: ['xrx'] },
  { value: 84, type: ['xrx'] },
]

/**
 * 按开始日期与测试类型计算下次提醒日期。
 * 无后续测试节点时返回 null（表示可标记已完成）。
 */
export const calcMaterialTestingNextDate = (
  type?: string | null,
  startDate?: string | null,
): string | null => {
  if (!type || !['xrx', 'tm', 'sz'].includes(type))
    return null
  if (!startDate)
    return null

  const today = dayjs().startOf('day')
  const options = MATERIAL_TEST_DATE_OPTIONS
    .filter(item => item.type.includes(type))
    .sort((a, b) => a.value - b.value)
  if (!options.length)
    return null

  const testDates = options.map(item =>
    dayjs(startDate).add(item.value, 'day').startOf('day'),
  )
  const latestTestDate = testDates[testDates.length - 1]
  if (latestTestDate.isBefore(today))
    return null

  const nextTestDate = testDates.find(d => d.isAfter(today))
  if (!nextTestDate)
    return null

  return nextTestDate.format('YYYY-MM-DD')
}
