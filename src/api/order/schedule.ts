import type { TableData } from '@/types/common/tableData'
import type { OrderProductionSchedule } from '@/types/order/orderProductionSchedule'
import http from '@/utils/request'

/** 分页查询工单列表（t_order_production_schedule） */
export function listOrderSchedule(query?: Record<string, unknown>) {
  return http.get<TableData<OrderProductionSchedule>>('/order/schedule/list', query)
}