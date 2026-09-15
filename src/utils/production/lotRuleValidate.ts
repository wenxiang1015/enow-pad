import type { Dict } from '@/types/common/dict'
import type { LotRuleItem } from '@/types/production/lotRuleItem'
import {
  formatLotRuleDate,
  getLotRuleNewlineValue,
  getLotRuleSpaceValue,
  isLotRuleDateItem,
  isLotRuleDictItem,
  isLotRuleNewlineItem,
  isLotRuleSpaceItem,
  isLotRuleSpecItem,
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

export function buildLotRulePreviewText(ruleItems: LotRuleItem[], previewDate = new Date(), spec?: string | null) {
  return ruleItems.map((item) => {
    if (isLotRuleDateItem(item))
      return formatLotRuleDate(previewDate, item.dateFormat) || '?'

    if (isLotRuleSpaceItem(item))
      return getLotRuleSpaceValue(item)

    if (isLotRuleNewlineItem(item))
      return getLotRuleNewlineValue(item)

    if (isLotRuleSpecItem(item))
      return spec || '?'

    const dictItems = (item.array || []).filter((dict) => {
      const entry = dict as LotRuleDictEntry
      return getDictEntryLabel(entry) || getDictEntryValue(entry)
    })
    const matchedDict = dictItems.find(dict => getDictEntryValue(dict as LotRuleDictEntry))
    const firstValue = matchedDict ? getDictEntryValue(matchedDict as LotRuleDictEntry) : undefined
    return firstValue || '?'
  }).join('')
}

/** 取编辑页「示例」列文本 */
export function getLotRuleItemExampleText(item?: LotRuleItem | null) {
  if (!item || item.example == null)
    return ''
  return String(item.example).trim() || ''
}

/**
 * 组装规则示例：优先用各段 example，换行/空格无 example 时按配置插入实际字符
 */
export function buildLotRuleExampleText(ruleItems: LotRuleItem[]) {
  if (!ruleItems.length)
    return ''

  return ruleItems.map((item) => {
    const exampleText = getLotRuleItemExampleText(item)
    if (exampleText)
      return exampleText
    if (isLotRuleNewlineItem(item))
      return getLotRuleNewlineValue(item)
    if (isLotRuleSpaceItem(item))
      return getLotRuleSpaceValue(item)
    return ''
  }).join('')
}

export function buildLotRuleTextSegments(description: string, ruleItems: LotRuleItem[] = []) {
  if (!description)
    return [] as Array<{ text: string, highlight: boolean }>

  const specialLabels = new Set(
    ruleItems
      .filter(item => isLotRuleSpaceItem(item) || isLotRuleNewlineItem(item))
      .map(item => item.label)
      .filter((label): label is string => !!label),
  )

  return description.split('+').map((part) => {
    const trimmed = part.trim()
    const highlight = specialLabels.has(part)
      || specialLabels.has(trimmed)
      || /^(?:空格|换行)/.test(trimmed)
    return { text: part, highlight }
  })
}

export function parseLotRuleImgs(imgs?: string | null) {
  if (!imgs)
    return [] as string[]
  return String(imgs).split(',').map(item => item.trim()).filter(Boolean)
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
  if (!values.length) {
    if (isLastItem && remaining)
      return remaining
    return null
  }

  // 非末段只取一个字典值（如工厂代码 J）
  if (!isLastItem)
    return values.find(value => remaining.startsWith(value)) || null

  // 末段可连续拼接多个字典值（如对照表 BFJIJC = B+F+J+I+J+C）
  let consumed = ''
  let rest = remaining
  while (rest) {
    const matched = values.find(value => rest.startsWith(value))
    if (!matched)
      break
    consumed += matched
    rest = rest.slice(matched.length)
  }

  return consumed || null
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

function matchNewlineSegment(remaining: string, item: LotRuleItem) {
  const count = Math.max(1, Number(item?.newlineCount) || 1)
  let rest = remaining
  let consumed = ''
  for (let i = 0; i < count; i += 1) {
    if (rest.startsWith('\r\n')) {
      consumed += '\r\n'
      rest = rest.slice(2)
      continue
    }
    if (rest.startsWith('\n') || rest.startsWith('\r')) {
      consumed += rest[0]
      rest = rest.slice(1)
      continue
    }
    return null
  }
  return consumed
}

function matchSpecSegment(remaining: string, item: LotRuleItem, isLastItem: boolean, spec?: string | null) {
  if (spec) {
    return remaining.startsWith(spec) ? spec : null
  }
  if (isLastItem && remaining)
    return remaining
  // 无规格上下文时，先吃掉到下一个空白/换行前的内容
  const matched = remaining.match(/^\S+/)
  return matched?.[0] || null
}

function normalizeLotCodeNewlines(lotCode: string) {
  return lotCode.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

export function validateLotCode(lotCode: string, ruleItems: LotRuleItem[], spec?: string | null) {
  const normalizedCode = normalizeLotCodeNewlines(lotCode || '').trim()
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
    else if (isLotRuleNewlineItem(item))
      matched = matchNewlineSegment(remaining, item)
    else if (isLotRuleSpecItem(item))
      matched = matchSpecSegment(remaining, item, isLastItem, spec)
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
