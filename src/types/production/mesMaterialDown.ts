/** 下料 t_mes_material_down */
export interface MesMaterialDown {
  id?: number
  /** e10发料主键（表字段 materila_id） */
  materialId?: number
  /** 生产批 */
  lotNo?: string
  /** 品号（关联展示） */
  itemCode?: string
  /** 批号（关联展示） */
  lotCode?: string
  /** 下料量 */
  nums?: number | string
  /** 原因类型 */
  typeId?: number
  /** 原因类型名称 */
  typeName?: string
  /** 工单(下料转) */
  scheduleCode?: string
  createBy?: string
  createTime?: string
  remark?: string
}
