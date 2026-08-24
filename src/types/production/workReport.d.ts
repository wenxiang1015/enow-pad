export interface WorkReportForm {
  id?: number
  verificationId?: number
  equipmentNo?: string
  lotNo?: string
  itemCode?: string
  itemName?: string
  batchNumber?: string
  workerReport?: string
  reportedQuantity?: number
  productionDuration?: number
  averageCapacity?: string
  intermittentCapacity?: string
  startTime?: string
  createTime?: string
}
