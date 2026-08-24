export interface MaterialInspectionItem {
  id?: number | string
  code?: string
  category?: string
  title?: string
  yqIds?: number[]
  standardVal?: string
  methodCode?: string
  methodArray?: string[]
  dataArray?: Record<string, string>[]
  frequency?: string
  result?: string | null
  conclusion?: string | null
}

export interface QcMaterialRecord {
  id?: number
  sampleId?: number
  itemCode?: string
  itemName?: string
  lotCode?: string
  factory?: string
  spec?: string
  arrivedNums?: number | string
  docNo?: string
  conclusion?: string
  contentsConclusion?: string
  microbiologicalConclusion?: string
  errorType?: string
  errorDescription?: string
  handlingComments?: string
  handleTime?: string
  isSpec?: number
  isValuable?: number
  isNew?: number
  createBy?: string
  createTime?: string
  imgs?: string
  videos?: string
  files?: string
  itemArray?: string
  microbeDate?: string
}

export interface JcYqItem {
  id: number
  title: string
}
