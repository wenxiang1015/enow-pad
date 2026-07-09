/**
 * ���Ź������ڸ�ʽ����MySQL DATE_FORMAT ���
 * ʾ����%Y%m%d -> 20250101��%Y��%m��%d�� -> 2025��01��01��
 */

const MYSQL_DATE_TOKENS: Array<[string, (date: Date) => string]> = [
  ['%Y', date => String(date.getFullYear())],
  ['%y', date => String(date.getFullYear()).slice(-2)],
  ['%m', date => String(date.getMonth() + 1).padStart(2, '0')],
  ['%c', date => String(date.getMonth() + 1)],
  ['%d', date => String(date.getDate()).padStart(2, '0')],
  ['%e', date => String(date.getDate())],
  ['%H', date => String(date.getHours()).padStart(2, '0')],
  ['%h', (date) => {
    const hour = date.getHours() % 12 || 12
    return String(hour).padStart(2, '0')
  }],
  ['%i', date => String(date.getMinutes()).padStart(2, '0')],
  ['%s', date => String(date.getSeconds()).padStart(2, '0')],
]

export function formatLotRuleDate(date: Date | string | number | null | undefined, pattern?: string | null) {
  if (!date || !pattern)
    return ''

  const targetDate = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(targetDate.getTime()))
    return ''

  let result = pattern
  MYSQL_DATE_TOKENS.forEach(([token, getter]) => {
    result = result.split(token).join(getter(targetDate))
  })
  return result
}

export function isLotRuleDateItem(item?: LotRuleItemLike | null) {
  return !!item && item.type === 'date'
}

export function isLotRuleSpaceItem(item?: LotRuleItemLike | null) {
  return !!item && item.type === 'space'
}

export function isLotRuleDictItem(item?: LotRuleItemLike | null) {
  return !!item && (item.type === 'dict' || !item.type)
}

export function getLotRuleSpaceCount(item?: LotRuleItemLike | null) {
  const count = Number(item?.spaceCount)
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 1
}

export function getLotRuleSpaceValue(item?: LotRuleItemLike | null) {
  return ' '.repeat(getLotRuleSpaceCount(item))
}

interface LotRuleItemLike {
  type?: string
  spaceCount?: number
}
