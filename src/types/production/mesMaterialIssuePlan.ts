/** 创建领料单前的预排结果 */
export interface MesMaterialIssuePlanLine {
  itemCode?: string
  itemName?: string
  mb005?: string
  lotCode?: string
  warehouseCode?: string
  warehouseName?: string
  binCode?: string
  /** 本次申请数量 */
  qty?: number | string
  /** 待领数量 */
  needQty?: number | string
  /** 需领用量 */
  requIncludeMultQty?: number | string
  /** 已领用量 */
  issuedQty?: number | string
  ineffectiveDate?: string
  unitCode?: string
  docTypeNo?: string
  docTypeName?: string
}

export interface MesMaterialIssuePlan {
  moNo?: string
  workCenterCode?: string
  workCenterName?: string
  docCount?: number
  lines?: MesMaterialIssuePlanLine[]
}
