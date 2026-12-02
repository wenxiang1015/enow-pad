import type { E10ArrivalItem } from '@/types/e10/e10ArrivalItem'
import http from '@/utils/request'

/** 领/退料明细列表（ERP ISSUE_RECEIPT_D），Pad 接口为 GET */
export function allIssueReceiptD(data?: Partial<E10ArrivalItem>) {
  return http.get<E10ArrivalItem[]>('/e10/allIssueReceiptD', data)
}