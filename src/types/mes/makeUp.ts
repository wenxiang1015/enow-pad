/** 配制工艺 t_mes_make_up */
export interface MesMakeUp {
  id?: number
  lotNo?: string
  labCode?: string
  erpCode?: string
  productNo?: string
  productName?: string
  equipmentNo?: string
  lotCode?: string
  processArray?: string
  clArray?: string
  itemArrayT0?: string
  adjustArray?: string
  makeNums?: number | string
  waterNums?: number | string
  theoryNums?: number | string
  actualNums?: number | string
  wlRate?: number | string
  wlReason?: string
  remark?: string
  startTime?: string
  endTime?: string
}

export interface MakeUpBalanceInfo {
  outNums?: number | string | null
  qyNums?: number | string | null
  loss?: number | string | null
  actualOutput?: number | string | null
  wlRate?: number | string | null
  wlRateStandard?: string
}
