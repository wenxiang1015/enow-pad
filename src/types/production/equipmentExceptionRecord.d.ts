export interface EquipmentExceptionRecord {
  id?: number
  verificationId?: number
  equipmentNo?: string
  lineNo?: string
  lotNo?: string
  itemCode?: string
  itemName?: string
  batchNumber?: string
  abnormalReason?: string
  submitter?: string
  abnormalTime?: string
  normalTime?: string
  maintainerName?: string
  evaluation?: string
  remark?: string
}
