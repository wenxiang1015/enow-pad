import type { Dict } from '@/types/common/dict'
import type { LotRuleItem } from '@/types/production/lotRuleItem'
import {
  formatLotRuleDate,
  getLotRuleSpaceCount,
  getLotRuleSpaceValue,
  isLotRuleDateItem,
  isLotRuleDictItem,
  isLotRuleSpaceItem,
} from '@/utils/production/lotRuleDateFormat'

export interface LotRulePreviewSegment {
  key: string | number
  value: string
  displayValue?: string
  type?: 'date' | 'space' | 'dict'
  isSpace?: boolean
  label?: string | null
  dictText?: string
  showRemark?: boolean
}

export const LOT_RULE_MB005_OPTIONS = [
  { label: '成品', value: '101' },
  { label: '裸装品', value: '102' },
  { label: '半成品', value: '103' },
]

type LotRuleDictEntry = Dict & {
  label?: string | null
  value?: string | null
}

function getDictEntryLabel(dict: LotRuleDictEntry) {
  return dict.label ?? dict.dictLabel
}

function getDictEntryValue(dict: LotRuleDictEntry) {
  return dict.value ?? dict.dictValue
}

export function getLotRuleItemTypeLabel(type?: string | null) {
  if (type === 'date')
    return '日期格式'
  if (type === 'space')
    return '空格'
  return '字典映射'
}

export function getLotRuleMb005Label(type?: string | null) {
  return LOT_RULE_MB005_OPTIONS.find(item => item.value === type)?.label || type || '-'
}

export function buildLotRulePreviewSegments(ruleItems: LotRuleItem[], previewDate = new Date()) {
  return ruleItems.map((item, index) => {
    if (isLotRuleDateItem(item)) {
      const value = formatLotRuleDate(previewDate, item.dateFormat) || '?'
      const remarkText = item.remark
      const dictText = remarkText || `格式: ${item.dateFormat || '未设置'}`
      return {
        key: item._key || index,
        value,
        type: 'date',
        label: item.label,
        dictText,
        showRemark: !!remarkText,
      }
    }

    if (isLotRuleSpaceItem(item)) {
      const count = getLotRuleSpaceCount(item)
      const value = getLotRuleSpaceValue(item)
      const remarkText = item.remark
      const dictText = remarkText || `空格 × ${count}`
      return {
        key: item._key || index,
        value,
        displayValue: count > 1 ? `[空格×${count}]` : '[空格]',
        type: 'space',
        isSpace: true,
        label: item.label,
        dictText,
        showRemark: !!remarkText,
      }
    }

    const dictItems = (item.array || []).filter((dict) => {
      const entry = dict as LotRuleDictEntry
      return getDictEntryLabel(entry) || getDictEntryValue(entry)
    })
    const firstValue = dictItems
      .map(dict => getDictEntryValue(dict as LotRuleDictEntry))
      .find(Boolean)
    const remarkText = item.remark
    const dictText = remarkText || dictItems.map((dict) => {
      const entry = dict as LotRuleDictEntry
      const label = getDictEntryLabel(entry)
      const value = getDictEntryValue(entry)
      if (label && value)
        return `${label}: ${value}`
      return label || value
    }).filter(Boolean).join('；')
    return {
      key: item._key || index,
      value: firstValue || '?',
      type: 'dict',
      label: item.label,
      dictText,
      showRemark: !!remarkText,
    }
  })
}

export function getLotRuleItemDetailText(item: LotRuleItem, previewDate = new Date()) {
  if (isLotRuleDateItem(item))
    return `格式 ${item.dateFormat || '-'}，预览 ${formatLotRuleDate(previewDate, item.dateFormat) || '-'}`

  if (isLotRuleSpaceItem(item)) {
    const count = getLotRuleSpaceCount(item)
    return count > 1 ? `空格 × ${count}` : '空格 × 1'
  }

  if (isLotRuleDictItem(item)) {
    const dictItems = (item.array || []).filter((dict) => {
      const entry = dict as LotRuleDictEntry
      return getDictEntryLabel(entry) || getDictEntryValue(entry)
    })
    if (!dictItems.length)
      return '不限定具体值'
    return dictItems.map((dict) => {
      const entry = dict as LotRuleDictEntry
      const label = getDictEntryLabel(entry)
      const value = getDictEntryValue(entry)
      if (label && value)
        return `${label}: ${value}`
      return label || value
    }).filter(Boolean).join('；')
  }

  return '-'
}

export function getLotRuleDictRows(item: LotRuleItem) {
  return (item.array || []).map((dict) => {
    const entry = dict as LotRuleDictEntry
    return {
      label: getDictEntryLabel(entry) || '-',
      value: getDictEntryValue(entry) || '-',
    }
  }).filter(row => row.label !== '-' || row.value !== '-')
}
