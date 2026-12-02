/** 生产批人员工时 t_mes_user_hours */
export interface MesUserHours {
  id?: number
  /** 生产批号（维度） */
  lotNo?: string
  startTime?: string
  endTime?: string
  userCode?: string
  minutes?: number
  nickName?: string
  section?: string
  /** 类型：0有效 1无效 2休息 */
  type?: string
  /** 无效/休息子类型（与暂停原因同一字典） */
  invalidType?: string
  remark?: string
  createBy?: string
  createTime?: string
  /** 性别：0男 1女（现况看板展示用） */
  sex?: string
  userId?: number
}
