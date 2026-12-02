/** ERP 品号库位库存 */
export interface ItemStock {
  itemCode?: string
  lotCode?: string
  itemName?: string
  unitCode?: string
  itemSpecification?: string
  warehouseCode?: string
  warehouseName?: string
  binCode?: string
  locationCode?: string
  inventoryQty?: number | string
  effectiveDate?: string
  ineffectiveDate?: string
}
