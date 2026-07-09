import type { Dict } from '@/types/common/dict'

export interface LotRuleItem {
  _key?: string
  label?: string | null
  remark?: string | null
  type?: 'dict' | 'date' | 'space' | string
  dateFormat?: string
  spaceCount?: number
  array?: Dict[]
}
