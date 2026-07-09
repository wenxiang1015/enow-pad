import type { Dict } from '@/types/common/dict'
import type { LotRuleItem } from '@/types/production/lotRuleItem'
import {
  formatLotRuleDate,
  getLotRuleSpaceValue,
  isLotRuleDateItem,
  isLotRuleDictItem,
  isLotRuleSpaceItem,
} from '@/utils/production/lotRuleDateFormat'

const DATE_TOKEN_REGEX: Array<[string, string]> = [
  ['%Y', '\\d{4}'],
  ['%y', '\\d{2}'],
  ['%m', '\\d{2}'],
  ['%c', '\\d{1,2}'],
  ['%d', '\\d{2}'],
  ['%e', '\\d{1,2}'],
  ['%H', '\\d{2}'],
  ['%h', '\\d{2}'],
  ['%i', '\\d{2}'],
  ['%s', '\\d{2}'],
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

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function parseLotRuleItems(itemArray?: string | null) {
  if (!itemArray)
    return [] as LotRuleItem[]

  try {
    const parsed = JSON.parse(itemArray)
    return Array.isArray(parsed) ? parsed as LotRuleItem[] : []
  }
  catch {
    return [] as LotRuleItem[]
  }
}

export function buildLotRuleDescription(ruleItems: LotRuleItem[]) {
  return ruleItems
    .map(item => item.label)
    .filter(Boolean)
    .join('+')
}

export function buildLotRulePreviewText(ruleItems: LotRuleItem[], previewDate = new Date()) {
  return ruleItems.map((item) => {
    if (isLotRuleDateItem(item))
      return formatLotRuleDate(previewDate, item.dateFormat) || '?'

    if (isLotRuleSpaceItem(item))
      return getLotRuleSpaceValue(item)

    const dictItems = (item.array || []).filter((dict) => {
      const entry = dict as LotRuleDictEntry
      return getDictEntryLabel(entry) || getDictEntryValue(entry)
    })
    const matchedDict = dictItems.find(dict => getDictEntryValue(dict as LotRuleDictEntry))
    const firstValue = matchedDict ? getDictEntryValue(matchedDict as LotRuleDictEntry) : undefined
    return firstValue || '?'
  }).join('')
}

function buildDateFormatRegex(dateFormat?: string | null) {
  if (!dateFormat)
    return null

  let pattern = ''
  let index = 0
  while (index < dateFormat.length) {
    const token = DATE_TOKEN_REGEX.find(([key]) => dateFormat.startsWith(key, index))
    if (token) {
      pattern += token[1]
      index += token[0].length
      continue
    }
    pattern += escapeRegExp(dateFormat[index])
    index += 1
  }

  return new RegExp(`^${pattern}`)
}

function getDictValues(item: LotRuleItem) {
  return (item.array || [])
    .map(dict => getDictEntryValue(dict as LotRuleDictEntry)?.trim())
    .filter((value): value is string => !!value)
    .sort((a, b) => b.length - a.length)
}

function matchDictSegment(remaining: string, item: LotRuleItem, isLastItem: boolean) {
  const values = getDictValues(item)
  if (values.length) {
    const matched = values.find(value => remaining.startsWith(value))
    return matched || null
  }

  if (isLastItem && remaining)
    return remaining

  return null
}

function matchDateSegment(remaining: string, item: LotRuleItem) {
  const regex = buildDateFormatRegex(item.dateFormat)
  if (!regex)
    return null

  const matched = remaining.match(regex)
  return matched?.[0] || null
}

function matchSpaceSegment(remaining: string, item: LotRuleItem) {
  const spaceValue = getLotRuleSpaceValue(item)
  return remaining.startsWith(spaceValue) ? spaceValue : null
}

export function validateLotCode(lotCode: string, ruleItems: LotRuleItem[]) {
  const normalizedCode = lotCode?.trim()
  if (!ruleItems.length)
    return { valid: true as const }

  if (!normalizedCode)
    return { valid: false as const, message: '请填写物料批' }

  let remaining = normalizedCode
  for (let index = 0; index < ruleItems.length; index += 1) {
    const item = ruleItems[index]
    const isLastItem = index === ruleItems.length - 1
    let matched: string | null = null

    if (isLotRuleDateItem(item))
      matched = matchDateSegment(remaining, item)
    else if (isLotRuleSpaceItem(item))
      matched = matchSpaceSegment(remaining, item)
    else if (isLotRuleDictItem(item))
      matched = matchDictSegment(remaining, item, isLastItem)

    if (!matched) {
      const label = item.label || `第${index + 1}段`
      return {
        valid: false as const,
        message: `物料批不符合规则，${label}段格式不正确`,
      }
    }

    remaining = remaining.slice(matched.length)
  }

  if (remaining) {
    return {
      valid: false as const,
      message: '物料批不符合规则，存在多余字符',
    }
  }

  return { valid: true as const }
}
