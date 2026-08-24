export interface EquipmentItem {
  itemId?: number
  label?: string
  inspectionFlag?: string
}

export interface EquipmentInspectionRow {
  equipmentNo?: string
  equipmentName?: string
  createTime?: string
  itemList?: EquipmentItem[]
}
