import type { ApiResult } from '@/types/common/apiResult'
import type { ItemStock } from '@/types/e10/itemStock'
import type { MesMaterialIssuePlan } from '@/types/production/mesMaterialIssuePlan'
import type { MesMaterialItem } from '@/types/production/mesMaterialItem'
import type { MesMaterialItemLog } from '@/types/production/mesMaterialItemLog'
import http from '@/utils/request'

/** 按未领量和有效期预排领料单，不创建 */
export function previewMesMaterialPicking(moNo: string) {
  return http.post<ApiResult<MesMaterialIssuePlan>>('/production/mesMaterial/previewPicking', { moNo })
}

/** 确认后创建 E10 领料单，并保存发料主表和明细 */
export function createMesMaterialPicking(moNo: string) {
  return http.post<ApiResult<{ moNo?: string, docNos?: string[], lineCount?: number }>>('/production/mesMaterial/createPicking', { moNo })
}

/** 审核未审核的领料单 */
export function approveMesMaterialPicking(docNo: string) {
  return http.post<ApiResult>('/production/mesMaterial/approvePicking', { docNo })
}

/** 修改未审核领料单的 e10 领料数量 */
export function updateMesMaterialPickingQty(id: number, e10Nums: number) {
  return http.post<ApiResult>('/production/mesMaterial/updatePickingQty', { id, e10Nums })
}

/** 按工单同步领料单到 t_mes_material，并同步发料明细 */
export function syncMesMaterialFromIssue(moNo: string) {
  return http.post<ApiResult<{
    inserted?: number
    updated?: number
    unchanged?: number
    total?: number
  }>>('/production/mesMaterial/syncFromIssue', { moNo }, { skipLoading: true })
}

/** 按工单查询发料明细 */
export function listMesMaterialItem(params: { moNo?: string }) {
  return http.get<ApiResult<MesMaterialItem[]>>('/production/mesMaterialItem/list', params)
}

/** 按品号查库位库存，有效期从早到晚 */
export function listItemStock(itemCode: string) {
  return http.get<ApiResult<ItemStock[]>>('/production/mesMaterialItem/stock', { itemCode })
}

/** 某条发料明细的仓库发料记录 */
export function listMesMaterialItemIssueLog(materialItemId: number) {
  return http.get<ApiResult<MesMaterialItemLog[]>>('/production/mesMaterialItem/issueLog/list', { materialItemId })
}

/** 追加仓库发料，求和后回写仓库发料量 */
export function addMesMaterialItemIssueLog(data: { materialItemId: number, nums: number }) {
  return http.post<ApiResult<{ issueNums?: number | string }>>('/production/mesMaterialItem/issueLog', data)
}
