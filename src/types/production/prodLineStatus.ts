import type { EquipmentExceptionRecord } from '@/types/production/equipmentExceptionRecord'
import type { MesUserHours } from '@/types/production/mesUserHours'

/** 生产现况看板行（对齐后台 /prod/status） */
export interface ProdLineStatus {
  id?: number
  lotNo?: string
  lotCode?: string
  lineNo?: string
  workDate?: string
  sailings?: string
  factory?: string
  createBy?: string
  createTime?: string
  itemCode?: string
  itemName?: string
  spec?: string
  openJson?: string
  firstJson?: string
  closeJson?: string
  cleanJson?: string
  referenceMaterial?: number
  netContentSc?: number
  batchNo?: number
  codingRules?: number
  outerBox?: number
  environment?: number
  netContent?: number | string
  sampleNums?: number | string
  defectiveNums?: number | string
  personNums?: number | string
  planPeopleNum?: number | string
  standardNums?: number | string
  standardCapacity?: string
  nums?: number | string
  reportedQuantity?: number | string
  users?: MesUserHours[]
  exceptions?: EquipmentExceptionRecord[]
}
