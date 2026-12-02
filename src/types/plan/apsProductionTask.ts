/** APS 排产任务 aps_production_task */
export interface ApsProductionTask {
  id?: number
  taskCode?: string
  lineNo?: string
  equipmentCode?: string
  productNo?: string
  productName?: string
  /** 物料属性：101原料、102成品、103半成品 */
  mb005?: string
  batchPlanQuantity?: string | number
  planStartTime?: string
  dayNightShift?: number | string
}
