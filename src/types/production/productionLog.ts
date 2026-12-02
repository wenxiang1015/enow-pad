/** 生产记录表物料批 */
export interface ProductionLogLot {
  lotCode?: string
  upNums?: string
  usageNums?: string
  remainNums?: string
  samplingNums?: string
  defectiveNums?: string
  defectiveReason?: string
  incomingDefectNums?: string
  incomingDefectReason?: string
  incomingMoreNums?: string
  incomingLessNums?: string
  returnText?: string
}

/** 生产记录表物料行 */
export interface ProductionLogMaterial {
  seq?: number
  materialCode?: string
  unit?: string
  materialName?: string
  bomNums?: string
  standardNums?: string
  usageSum?: string
  theoryNums?: string
  lossRate?: string
  balanceRate?: string
  balanceStandard?: string
  reason?: string
  lots?: ProductionLogLot[]
}

/** 生产记录表裸品拆解 */
export interface ProductionLogLp {
  itemCode?: string
  sampleNums?: string
  defectiveNums?: string
}

/** 生产记录表班次行 */
export interface ProductionLogDayLine {
  workDate?: string
  shift?: string
  lineNo?: string
  leader?: string
  lotCode?: string
  productNums?: string
  inboundNums?: string
  defectiveNums?: string
  sampleNums?: string
  sampleReason?: string
  pieceNums?: string
  lpList?: ProductionLogLp[]
}

/** 与 APS 生产记录表导出一致的视图 */
export interface ProductionLogView {
  customerName?: string
  orderNo?: string
  productName?: string
  productNo?: string
  lotNo?: string
  planQuantity?: string
  productNums?: string
  actualNums?: string
  materials?: ProductionLogMaterial[]
  dayLines?: ProductionLogDayLine[]
  totalProductNums?: string
  totalInboundNums?: string
  totalDefectiveNums?: string
  totalSampleNums?: string
  totalLpSampleNums?: string
  totalLpDefectiveNums?: string
  recorder?: string
  auditor?: string
  reviewer?: string
  docNo?: string
}
