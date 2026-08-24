export interface MesLotDayLineJsonValue {
  status?: string
  conclusion?: string
  opUser?: string
  opTime?: string
  submitUser?: string
  submitTime?: string
  auditUser?: string
  auditTime?: string
  rejectReason?: string
  array?: unknown[]
  [key: string]: unknown
}

export const MES_LOT_DAY_LINE_JSON_STATUS = {
  DRAFT: '0',
  PENDING: '1',
  PASS: '2',
  REJECT: '3',
} as const

export const parseMesLotDayLineJson = (value?: string): MesLotDayLineJsonValue | null => {
  if (!value)
    return null
  try {
    return JSON.parse(value) as MesLotDayLineJsonValue
  }
  catch {
    return null
  }
}

/** 解析 JSON 审核状态（兼容旧数据） */
export const getMesLotDayLineJsonStatus = (value?: string): string => {
  const json = parseMesLotDayLineJson(value)
  if (!json)
    return MES_LOT_DAY_LINE_JSON_STATUS.DRAFT
  if (json.status !== undefined && json.status !== null && json.status !== '')
    return String(json.status)
  if (json.conclusion === '符合')
    return MES_LOT_DAY_LINE_JSON_STATUS.PASS
  if (json.conclusion === '不符合')
    return MES_LOT_DAY_LINE_JSON_STATUS.REJECT
  if (json.opTime)
    return MES_LOT_DAY_LINE_JSON_STATUS.PENDING
  return MES_LOT_DAY_LINE_JSON_STATUS.DRAFT
}

export const getMesLotDayLineJsonConclusion = (value?: string): string => {
  return parseMesLotDayLineJson(value)?.conclusion || ''
}

export const getMesLotDayLineJsonRejectReason = (value?: string): string => {
  return parseMesLotDayLineJson(value)?.rejectReason || ''
}

/** 清除修改后残留的审核/驳回信息，便于重新填写状态 */
export const clearMesLotDayLineJsonRejectInfo = <T extends MesLotDayLineJsonValue>(json: T): T => {
  const result = { ...json }
  delete result.conclusion
  delete result.auditUser
  delete result.auditTime
  delete result.rejectReason
  delete result.status
  return result
}

export const canEditMesLotDayLineJson = (value?: string): boolean => {
  const status = getMesLotDayLineJsonStatus(value)
  return status === MES_LOT_DAY_LINE_JSON_STATUS.DRAFT || status === MES_LOT_DAY_LINE_JSON_STATUS.REJECT
}

export const canSubmitMesLotDayLineJson = (value?: string): boolean => {
  return canEditMesLotDayLineJson(value)
}

export const canCancelSubmitMesLotDayLineJson = (value?: string): boolean => {
  return getMesLotDayLineJsonStatus(value) === MES_LOT_DAY_LINE_JSON_STATUS.PENDING
}

export const canAuditMesLotDayLineJson = (value?: string): boolean => {
  return getMesLotDayLineJsonStatus(value) === MES_LOT_DAY_LINE_JSON_STATUS.PENDING
}

export type MesLotDayLineJsonType = 'open' | 'first' | 'close'

export const getMesLotDayLineJsonField = (type: MesLotDayLineJsonType) => {
  const map: Record<MesLotDayLineJsonType, 'openJson' | 'firstJson' | 'closeJson'> = {
    open: 'openJson',
    first: 'firstJson',
    close: 'closeJson',
  }
  return map[type]
}

export const renderMesLotDayLineJsonIcon = (value?: string) => {
  const status = getMesLotDayLineJsonStatus(value)
  if (status === MES_LOT_DAY_LINE_JSON_STATUS.PASS)
    return 'pass'
  if (status === MES_LOT_DAY_LINE_JSON_STATUS.REJECT)
    return 'reject'
  if (status === MES_LOT_DAY_LINE_JSON_STATUS.PENDING)
    return 'pending'
  if (value)
    return 'draft'
  return 'empty'
}
