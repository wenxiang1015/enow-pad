/** 仓库发料明细 t_mes_material_item_log */
export interface MesMaterialItemLog {
  id?: number
  /** 发料明细主键 */
  materialItemId?: number
  /** 数量 */
  nums?: number | string
  createBy?: string
  createTime?: string
}
