export interface CpInspection {
  id?: number
  dayId?: number
  lotNo?: string
  lotCode?: string
  opNo?: string
  bcpCode?: string
  itemArray?: string
  /** JSON 字符串，存 jhlGroup 多组净含量数据 */
  jhlArray?: string
  qbArray?: string
  bzFhJson?: string
  remark?: string
  wgConclusion?: string
  gnConclusion?: string
  createBy?: string
  createTime?: string
}
