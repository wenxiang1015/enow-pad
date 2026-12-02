import type { ApiResult } from '@/types/common/apiResult'
import type { MesLotOpLog } from '@/types/production/mesLotOpLog'
import http from '@/utils/request'

export function listLotOpLog(query?: Record<string, unknown>) {
  return http.get<ApiResult<MesLotOpLog[]>>('/production/lotOpLog/list', query)
}

export function getLotOpLog(id: number) {
  return http.get<ApiResult<MesLotOpLog>>(`/production/lotOpLog/${id}`)
}

export function addLotOpLog(data: MesLotOpLog) {
  return http.post<ApiResult<unknown>>('/production/lotOpLog', data)
}

export function updateLotOpLog(data: MesLotOpLog) {
  return http.put<ApiResult<unknown>>('/production/lotOpLog', data)
}

export function delLotOpLog(id: number | string) {
  return http.delete<ApiResult<unknown>>(`/production/lotOpLog/${id}`)
}
