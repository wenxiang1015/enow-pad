import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { SysHrUser } from '@/types/hr/sysHrUser'
import http from '@/utils/request'

export function listHrUser(query: {
  pageNum: number
  pageSize: number
  nickName?: string
  workUserId?: string
  userCode?: string
  phonenumber?: string
  /** 1有 0无 */
  hasFace?: string
  /** 1有 0无 */
  hasSignature?: string
}) {
  return http.get<TableData<SysHrUser>>('/hr/user/list', { ...query })
}

export function listAllIncumbency(query?: { deptId?: number }) {
  return http.get<SysHrUser[] | ApiResult<SysHrUser[]>>(
    '/hr/user/allIncumbency',
    query,
    { skipLoading: true },
  )
}
