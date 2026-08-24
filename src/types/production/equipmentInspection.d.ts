import type { EquipmentItem } from '@/types/production/equipmentItem'

export interface EquipmentInspection {
  id?: number
  equipmentNo?: string
  lineNo?: string
  lotNo?: string
  productNo?: string
  productName?: string
  equipmentName?: string
  spec?: string
  createBy?: string
  createTime?: string
  updateBy?: string
  updateTime?: string
  remark?: string
  itemList?: EquipmentItem[]
}
