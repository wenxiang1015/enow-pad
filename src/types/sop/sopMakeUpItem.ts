/** 配制工艺明细 t_sop_make_up_item */
export interface SopMakeUpItem {
  id?: number | string
  makeUpId?: number | string
  processArray?: string
  erpCode?: string
  equipmentNo?: string
  upperLimit?: number | string
  lowerLimit?: number | string
  labCode?: string
  formulaCode?: string
  productName?: string
  clArray?: string
  itemArrayT0?: string
}

export interface MakeUpClItem {
  label?: string
  requirements?: string
  remark?: string
  type?: string
  options?: string[]
}

export interface MakeUpItemT0 {
  id?: number | string
  type?: string
  label?: string
  standardVal?: string
  actualVal?: string | number | null
}

export interface MakeUpProcessTimeItem {
  startTime?: string | null
  endTime?: string | null
  duration?: number
}

export interface MakeUpProcessParam {
  name?: string
  label?: string
  standVal?: number | string | null
  diffVal?: number | string | null
  standTime?: number | string | null
  diffTime?: number | string | null
  nums?: number | string | null
  duration?: number | string | null
  actualRange?: string
  actualRangeMin?: number | null
  actualRangeMax?: number | null
  array?: MakeUpProcessTimeItem[]
}

export interface MakeUpProcessEquipment {
  equipmentNo?: string
  process?: string
  array?: MakeUpProcessParam[]
}

export interface MakeUpProcessMaterial {
  subItem?: string
  materialCode?: string
  makeNums?: number | string
  nums?: number | string
  erpCode?: string
}

export interface MakeUpProcessItem {
  category?: string
  startTime?: string
  endTime?: string
  waterNums?: number | string
  materialArray?: MakeUpProcessMaterial[]
  equipmentArgs?: MakeUpProcessEquipment[]
}

export interface MakeEquipmentArgOption {
  label?: string
  value?: string
  diffVal?: number | string | null
}

export interface EsiItemLog {
  eventId?: string
  dataItemNo?: string
  dataItemName?: string
  equipmentNo?: string
  eventTime?: string
  actualValue?: string | number | null
}
