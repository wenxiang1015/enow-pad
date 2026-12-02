import type { MesDayLineUser } from '@/types/production/mesDayLineUser'

/** 上下工明细（线长当日各生产批合计明细） */
export interface DayLineUserHoursDetail {
  id?: number
  lotNo?: string
  lineNo?: string
  startTime?: string
  endTime?: string
  minutes?: number
  /** 0有效 1无效 2休息 */
  type?: string
  invalidType?: string
  createBy?: string
}

/** 人员工时汇总行 */
export interface DayLineUserHoursRow {
  userCode?: string
  nickName?: string
  userId?: number | string
  userType?: string
  sailings?: string
  attendanceStartTime?: string
  attendanceEndTime?: string
  attendanceMinutes?: number
  prodMinTime?: string
  prodMaxTime?: string
  /** 最早上工～最晚下工跨度（对比用，非三类合计） */
  prodMinutes?: number
  hoursArray?: DayLineUserHoursDetail[]
  /** type=0 合计分钟 */
  effectiveMinutes?: number
  /** type=1 合计分钟 */
  invalidMinutes?: number
  /** type=2 合计分钟 */
  restMinutes?: number
  /** 有效+无效+休息 */
  totalMinutes?: number
  /** 默认=总工时半点向下取整；已提报则用提报值 */
  wagesMinutes?: number | string | null
  remark?: string
  exceptionArray?: Array<number | string>
}

export interface DayLineUserHoursPayload {
  dayLineUser?: MesDayLineUser
  userHours?: DayLineUserHoursRow[]
}
