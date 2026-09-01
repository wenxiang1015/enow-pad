export interface ProductionProcessVerification {
  id?: number
  confirmer?: string
  itemCode?: string
  itemName?: string
  spec?: string
  lotNo?: string
  lotId?: number
  batchNumber?: string
  equipmentNo?: string
  shift?: number | string
  standardNums?: number
  standardCapacity?: string
  actualHeadcount?: number
  netContent?: string
  attributionDate?: string
  createTime?: string
  updateTime?: string
  openJson?: string
  firstJson?: string
  closeJson?: string
  mesLotDayLineId?: number
  /** 作业站 */
  opNo?: string
  /** 半成品物料批 JSON */
  bcpArray?: string
  cpSampleNums?: number
  cpDefectiveNums?: number
  scStatus?: string
  completeQty?: number
  remark?: string
}
