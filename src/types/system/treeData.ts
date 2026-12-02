/** 树形结构 sys_tree_data */
export interface SysTreeData {
  id?: number
  pid?: number
  label?: string
  type?: number
  parentLabel?: string
  remark?: string
  text?: string
  code?: string
  children?: SysTreeData[]
}
