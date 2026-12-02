/** 发料明细 t_mes_material_item */
export interface MesMaterialItem {
  id?: number
  /** 发料主键 */
  materialId?: number
  /** e10单号 */
  docNo?: string
  /** 品号 */
  itemCode?: string
  /** 批号 */
  lotCode?: string
  /** 仓库编号 */
  warehouseCode?: string
  /** 仓库名称 */
  warehouseName?: string
  /** 库位 */
  binCode?: string
  /** 工单号 */
  moNo?: string
  /** sap库存量 */
  nums?: number | string
  /** 仓库发料量 */
  issueNums?: number | string
  /** e10领料量 */
  e10Nums?: number | string
  /** 有效期 */
  ineffectiveDate?: string
  /** 审核状态 */
  status?: string
  /** 品名（关联 t_e10_item，不落库） */
  itemName?: string
  /** 品类（关联 t_e10_item，不落库） */
  mb005?: string
  createBy?: string
  createTime?: string
  updateBy?: string
  updateTime?: string
  remark?: string
}
