export interface WeightEquipmentItem {
  code?: string
  weight?: string | number
  unit?: string
}

export interface WeightEquipment {
  id?: number
  code?: string
  upperLimit?: string | number
  lowerLimit?: string | number
  mpe?: string | number
  unit?: string
  itemArray?: string
  remark?: string
}
