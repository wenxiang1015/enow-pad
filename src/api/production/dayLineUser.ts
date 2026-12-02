import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { DayLineUserHoursPayload } from '@/types/production/dayLineUserHours'
import type { MesDayLineUser } from '@/types/production/mesDayLineUser'
import type { ProdLineStatus } from '@/types/production/prodLineStatus'
import http from '@/utils/request'

export function listDayLineUser(query?: Record<string, unknown>) {
  return http.get<TableData<MesDayLineUser>>('/production/dayLineUser/list', query)
}

export function getDayLineUser(id: number) {
  return http.get<ApiResult<MesDayLineUser>>(`/production/dayLineUser/${id}`)
}

/** 线长最近一次名单，只含日期、班次和人员 JSON */
export function getLatestDayLineUser(userCode: string, excludeId?: number) {
  const params: Record<string, unknown> = { userCode }
  if (excludeId != null)
    params.excludeId = excludeId
  return http.get<ApiResult<MesDayLineUser | null>>('/production/dayLineUser/latest', params, { skipLoading: true })
}

export function getDayLineUserHours(id: number) {
  return http.get<ApiResult<DayLineUserHoursPayload>>(`/production/dayLineUser/${id}/userHours`)
}

/** 线长当日班次产线现况（对齐后台生产现况看板） */
export function getDayLineUserLineStatus(id: number) {
  return http.get<ApiResult<ProdLineStatus[]>>(`/production/dayLineUser/${id}/lineStatus`)
}

/** 保存线长工资工时提报 */
export function saveDayLineUserHours(id: number, userHours: Array<Record<string, unknown>>) {
  return http.put<ApiResult<unknown>>(`/production/dayLineUser/${id}/userHours`, { userHours })
}

export function addDayLineUser(data: MesDayLineUser) {
  return http.post<ApiResult<unknown>>('/production/dayLineUser', data)
}

export function updateDayLineUser(data: MesDayLineUser) {
  return http.put<ApiResult<unknown>>('/production/dayLineUser', data)
}

export function delDayLineUser(id: number | string) {
  return http.delete<ApiResult<unknown>>(`/production/dayLineUser/${id}`)
}
