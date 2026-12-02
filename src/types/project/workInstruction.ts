/** 作业指导书存档（只取查看所需字段） */
export interface WorkInstructionArchive {
  id?: number
  sopCode?: string
  customerName?: string
  productName?: string
  erpCode?: string
  fqUser?: string
  fqTime?: string
  firstUser?: string
  firstTime?: string
  confirmer?: string
  confirmTime?: string
  shUser?: string
  shTime?: string
  bomArray?: string
  cubicleArray?: string
  gzlContentArray?: string
  changeArray?: string
}

export interface WorkInstructionEquipmentType {
  id?: string | number
  label?: string
}

export interface WorkInstructionEquipmentUsage {
  id?: string | number
  dosage?: string | number
  label?: string
}

export interface WorkInstructionWorkType {
  id?: string | number
  parentLabel?: string
  label?: string
  homeworkDesc?: string
  homeworkImgs?: string | { url?: string }[]
  bomId?: string | number
  equipmentTypeArray?: WorkInstructionEquipmentUsage[]
}

export interface WorkInstructionSection {
  id?: string | number
  label?: string
  bomId?: string | number
  nums?: string | number
  productivity?: string | number
  workTypeArray?: WorkInstructionWorkType[]
}

export interface WorkInstructionCubicle {
  id?: string | number
  sectionArray?: WorkInstructionSection[]
}

export interface WorkInstructionBomItem {
  id?: string | number
  md001?: string
  md003?: string
  mb002?: string
  mb003?: string
  mb005?: string
  md006?: string | number
  md007?: string | number
  md008?: string | number
  md017?: string
  children?: WorkInstructionBomItem[]
}

export interface WorkInstructionContent {
  md003?: string
  mb002?: string
  spec?: string
  unit?: string
  upperLimit?: string | number
  lowerLimit?: string | number
  limitUnit?: string
}

export interface WorkInstructionChange {
  version?: string
  before?: string
  after?: string
  effectiveDate?: string
}

export interface WorkInstructionLot {
  customerName?: string
  productName?: string
  productNo?: string
}

export interface WorkInstructionDescPart {
  text: string
  highlight: boolean
}

/** BOM 某一级的合并格。span 为 0 时这一行不渲染，由上方单元格 rowspan 盖住 */
export interface WorkInstructionBomLevel {
  code: string
  name: string
  span: number
}

export interface WorkInstructionBomRow {
  key: string
  depth: number
  levels: WorkInstructionBomLevel[]
  md017: string
  mb003: string
  md006: string
  md007: string
  mb005: string
  md008: string
  section: string
}

export interface WorkInstructionProductivityRow {
  key: string
  name: string
  code: string
  type: string
  section: string
  nums: string
  productivity: string
  /** 品名、品号、类型合并行数，0 表示这一行不渲染这三列 */
  identitySpan: number
  /** 标准产能合并行数，0 表示这一行不渲染产能 */
  productivitySpan: number
}

export interface WorkInstructionStepRow {
  key: string
  no: number
  step: string
  images: string[]
  parts: WorkInstructionDescPart[]
}

export interface WorkInstructionView {
  sopCode: string
  lot: WorkInstructionLot
  contents: WorkInstructionContent[]
  productivity: WorkInstructionProductivityRow[]
  bomRows: WorkInstructionBomRow[]
  equipments: WorkInstructionEquipmentUsage[]
  steps: WorkInstructionStepRow[]
  changes: WorkInstructionChange[]
}
