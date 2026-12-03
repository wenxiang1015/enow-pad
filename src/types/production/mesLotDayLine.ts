/** 排班检验项目（inspection_array 元素） */
export interface MesLotDayLineInspectionItem {
  label?: string
  standard?: string
}

export interface MesLotDayLine {
  id?: number
  lotNo?: string
  lotId?: number
  lotCode?: string
  workDate?: string
  sailings?: string
  lineNo?: string
  openJson?: string
  closeJson?: string
  firstJson?: string
  bcpArray?: string
  /** JSON 数组：MesLotDayLineInspectionItem[] */
  inspectionArray?: string
  /** 裸品取样数据 JSON 数组 */
  lpArray?: string
  createBy?: string
  createTime?: string
  wgNums?: number
  gnNums?: number
  requirements?: string
  upperLimit?: number
  lowerLimit?: number
  gravity?: number
  gzlType?: string
  productName?: string
  spec?: string
  mb005?: string
  customerId?: number
  customerName?: string
  scheduleCode?: string
  factory?: string
  wipTime?: string
  /** 品号（列表 SQL 别名 itemCode） */
  itemCode?: string
  itemName?: string
  productNo?: string
  netContent?: number | string
  sampleNums?: number | string
  defectiveNums?: number | string
  customerNo?: string
  processNo?: string
  opNo?: string
  /** 数量等扩展字段 */
  nums?: number | string
  status?: string
  instanceId?: string
  actDefConfigId?: string
  fqUser?: string
  fqTime?: string
  shUser?: string
  shTime?: string
  rejectReason?: string
  remark?: string
  processId?: number
}
