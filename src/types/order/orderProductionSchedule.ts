/** 工单 t_order_production_schedule */
export interface OrderProductionSchedule {
  id?: number
  /** 真正工单号，对应 t_order_production_schedule.code */
  code?: string
  company?: string
  factory?: string
  createBy?: string
  createTime?: string
  singleCategory?: string
  workOrderNo?: string
  productNo?: string
  productName?: string
  mb005?: string
  unit?: string
  scheduleTime?: string
  planStartTime?: string
  planFinishedTime?: string
  planStartTimeActual?: string
  planFinishedTimeActual?: string
  statementOrNotTime?: string
  planNums?: number | string
  workProductionNums?: number | string
  workSamplingNums?: number | string
  ta017?: number | string
  diffNums?: number | string
  ta011?: string
  status?: string
  finishRate?: string | number
  isPush?: number
  isRk?: number
  isTk?: number
  customerOrderNo?: string
  customerName?: string
  sapOrderNo?: string
  natureType?: number
  standardPersonNums?: string
  sumPersonNums?: string
  productivity?: string
  sjProductivity?: string
  standardHours?: string
  totalHours?: string
}