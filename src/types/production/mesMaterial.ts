/** e10发料 t_mes_material */
export interface MesMaterial {
  id?: number
  /** 品号 */
  itemCode?: string
  /** 品名（来自 aps_inventory_analysis.material_name，不落库） */
  itemName?: string
  /** 批号 */
  lotCode?: string
  /** sap库存量 */
  nums?: number | string
  /** e10发料量 */
  e10Nums?: number | string
  /** 工单号 */
  moNo?: string
  createBy?: string
  createTime?: string
  updateBy?: string
  updateTime?: string
  remark?: string
  /**
   * 品类（来自 e10 领料明细 mb005，不落库）
   */
  mb005?: string
  /**
   * 同品号合并展示用的 rowspan（仅前端，不落库）
   * >0 为首行占行数，0 为后续行隐藏品号
   */
  itemCodeRowSpan?: number
}

/** 列表展平行：发料 + 上/下料明细 */
export interface MesMaterialDisplayRow {
  /** 行唯一键 */
  rowKey: string
  /** 发料主键 */
  materialId?: number
  itemCode?: string
  /** 品名（来自 aps_inventory_analysis.material_name） */
  itemName?: string
  lotCode?: string
  moNo?: string
  /** sap库存量 */
  nums?: number | string
  /** e10发料量 */
  e10Nums?: number | string
  mb005?: string
  /** 品号列 rowspan */
  itemCodeRowSpan?: number
  /** 批号/发料量/上料/下料按钮列 rowspan（同一发料多明细） */
  materialRowSpan?: number
  /** 是否显示上料、下料按钮（发料组首行） */
  showActions?: boolean
  /** up / down / 空 */
  opKind?: 'up' | 'down' | ''
  opTypeLabel?: string
  opNums?: number | string
  opCreateBy?: string
  opCreateTime?: string
  downTypeName?: string
  scheduleCode?: string
}
