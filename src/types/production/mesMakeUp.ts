/** MES 配制工艺（/mes/makeUp） */
export interface MesMakeUp {
  id?: number | string
  lotNo?: string
  labCode?: string
  erpCode?: string
  formulaCode?: string
  userCode?: string
  nickName?: string
  startTime?: string
  endTime?: string
  equipmentNo?: string
  makeNums?: string | number
  waterNums?: string | number
  theoryNums?: string | number
  actualNums?: string | number
  wlRate?: string | number
  wlReason?: string
  lotCode?: string
  makeUpArchiveCode?: string
  archiveId?: number | string
  makeUpId?: number | string
  remark?: string
  processArray?: string
}
