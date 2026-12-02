export interface WorkReportForm {
  id?: number
  equipmentNo?: string
  lotNo?: string
  lotId?: number
  verificationId?: number
  lotDayId?: number
  itemCode?: string
  itemName?: string
  batchNumber?: string
  delFlag?: number
  createTime?: string
  workerReport?: string
  reportedQuantity?: number | string
  productionDuration?: number | string
  averageCapacity?: string
  intermittentCapacity?: string
  startTime?: string | number
}
