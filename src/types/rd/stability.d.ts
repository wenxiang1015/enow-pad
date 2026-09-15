export interface Stability {
  id?: number
  customerName?: number
  projectNo?: string
  labNo?: string
  productName?: string
  formulaCode?: string
  standardType?: string
  pfType?: number
  stabilityNo?: string
  submitOrNote?: number
  similarFormula?: string
  stabilityCodeFrom?: string
  erpNo?: string
  appearance?: string
  color?: string
  smell?: string
  ph?: string
  viscosityHardness?: string
  centrifugation?: string
  remark?: string
  stabilityCode?: string
  ypFrom?: number
  batchNo?: string
  ypTime?: string
  stabilityStatus?: number
  songyangren?: string
  jyUser?: string
  startTime?: string
  endTime?: string
  conclusion?: string
  createdTime?: string
  qrCode?: string
  recordArray?: string
  colArray?: string
  cycleRecordArray?: string
  cycleColArray?: string
  files?: string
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
