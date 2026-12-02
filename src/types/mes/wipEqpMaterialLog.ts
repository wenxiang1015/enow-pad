/** MES 上料异动历程 tblwipeqpmateriallog */
export interface WipEqpMaterialLog {
  sid?: string
  materialno?: string
  materialName?: string
  baselotno?: string
  qty?: number | string
  mode?: number | string
  recorddate?: string
  equipmentno?: string
}
