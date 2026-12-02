/** 与 PC 端 FileUpload 保存结构对齐 */
export interface SimpleFileItem {
  name: string
  url: string
  size?: number
  state?: number
  remark?: string
  createdTime?: string
  createBy?: string
  uid?: number
  status?: string
}
