export interface EquipmentRepairRecord {
  id?: number
  /** 设备编号 */
  equipmentCode?: string
  /** 设备名称，列表关联查询 */
  equipmentName?: string
  /** 关联设备异常记录，扫码时可选 */
  exceptionRecordId?: number
  /** 关联异常描述 */
  exceptionReason?: string
  exceptionEquipmentNo?: string
  exceptionType?: string
  exceptionSubmitter?: string
  exceptionAbnormalTime?: string | number
  /** 0待维修 2待确认 1已完成 */
  status?: string | number
  /** 维修记录 */
  repairContent?: string
  /** 完成照片，逗号分隔 */
  imgs?: string
  finishBy?: string
  finishNickName?: string
  finishTime?: string | number
  createBy?: string
  createNickName?: string
  createTime?: string | number
  remark?: string
}
