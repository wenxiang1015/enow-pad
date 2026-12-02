/** 上料 t_mes_material_up */
export interface MesMaterialUp {
  id?: number
  /** e10发料主键 */
  materialId?: number
  /** 生产批 */
  lotNo?: string
  /** 品号（关联展示） */
  itemCode?: string
  /** 批号（关联展示） */
  lotCode?: string
  /** 上料量 */
  nums?: number | string
  createBy?: string
  createTime?: string
  remark?: string
}
