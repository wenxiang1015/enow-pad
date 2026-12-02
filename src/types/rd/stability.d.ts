export interface Stability {
  id?: number
  customerName?: number
  projectNo?: string
  labNo?: string
  productName?: string
  formulaId?: number
  formulaCode?: string
  standardType?: string
  pfType?: number
  stabilityNo?: string
  submitOrNote?: number
  similarFormula?: string
  stabilityCodeFrom?: string
  relationRemark?: string
  erpNo?: string
  appearance?: string
  color?: string
  smell?: string
  ph?: string
  viscosityHardness?: string
  centrifugation?: string
  microscopicStructure?: string
  remark?: string
  stabilityCode?: string
  ypFrom?: number
  batchNo?: string
  ypTime?: string
  stabilityStatus?: number
  createBy?: string
  jyUser?: string
  startTime?: string
  endTime?: string
  /** 下次测试日期 */
  nextDate?: string
  conclusion?: string
  remind?: string
  note?: string
  createdTime?: string
  qrCode?: string
  recordArray?: string
  colArray?: string
  cycleRecordArray?: string
  cycleColArray?: string
  files?: string
  /** 异常图片图片，逗号分隔 URL */
  imgs?: string
  /** APP 送样快照，只读展示 */
  temperatureLabels?: string
  physicalTestLabels?: string
  otherCondition?: string
}

/** Column label item */
export interface StabilityColItem {
  label: string
}

/** Cell value */
export interface StabilityCell {
  value?: string | null
  unit?: string | null
  recordUser?: string | null
  recordTime?: string | null
}

/** Test item row */
export interface StabilityTestItem {
  label: string
  array: StabilityCell[]
}

/** Temperature group */
export interface StabilityRecordGroup {
  template: string
  period: string
  array: StabilityTestItem[]
}
