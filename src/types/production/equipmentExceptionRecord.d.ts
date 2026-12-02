export interface EquipmentExceptionRecord {
  id?: number
  verificationId?: number
  lotDayId?: number
  lotId?: number
  equipmentNo?: string
  lineNo?: string
  lotNo?: string
  itemCode?: string
  itemName?: string
  batchNumber?: string
  /** 异常类型 */
  type?: string
  /** 涉及人数 */
  personNums?: number
  /** 上报图片 */
  imgs?: string
  /** 产线状态：0正常 1异常 */
  status?: number
  abnormalReason?: string
  submitter?: string
  abnormalTime?: string | number
  normalTime?: string | number
  evaluation?: string
  finishUser?: number
  finishUserName?: string
  finishTime?: string | number
  updateUser?: string
  remark?: string
}
