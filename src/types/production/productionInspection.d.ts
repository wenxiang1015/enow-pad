export interface ProductionInspection {
  id?: number
  verificationId?: number
  lotDayId?: number
  equipmentNo?: string
  lotNo?: string
  itemCode?: string
  itemName?: string
  batchNumber?: string
  confirmer?: string
  createBy?: string
  createTime?: string
  remark?: string
  /** JSON：[{label, value}] */
  itemArray?: string
}
