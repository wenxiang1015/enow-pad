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
