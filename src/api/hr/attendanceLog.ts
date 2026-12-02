import type { AttendanceLog } from '@/types/hr/attendanceLog'
import http from '@/utils/request'

/** 按用户 + 日期查询打卡明细 */
export function allAttendanceLog(data: {
  userId?: number | string
  searchDateArray?: string[]
}) {
  return http.post<AttendanceLog[]>('/hr/attendanceLog/all', data)
}
