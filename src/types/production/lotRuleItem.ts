import type { Dict } from '@/types/common/dict'

export interface LotRuleItem {
  _key?: string
  label?: string | null
  remark?: string | null
  example?: string | null
  type?: 'dict' | 'date' | 'space' | 'newline' | 'spec' | string
  dateFormat?: string
  spaceCount?: number
  newlineCount?: number
  array?: Dict[]
}
