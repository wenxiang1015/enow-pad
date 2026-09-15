/**
 * 生产批格式校验：前后不能有空格/换行，中间不能连续空格或连续换行。
 * @returns 错误文案；通过时返回 null
 */
export function validateLotNoFormat(lotNo?: string | null): string | null {
  if (lotNo == null || lotNo === '')
    return '请填写生产批'
  if (/^[ \r\n]/.test(lotNo) || /[ \r\n]$/.test(lotNo))
    return '生产批前后不能有空格或换行'
  if (/ {2,}/.test(lotNo))
    return '生产批中间不能有连续空格'
  const normalized = lotNo.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  if (/\n{2,}/.test(normalized))
    return '生产批中间不能有连续换行'
  return null
}

/** 将生产批中的换行替换为空格，供 E10 使用（不修改原 lotNo） */
export function buildE10CodeFromLotNo(lotNo?: string | null): string {
  if (!lotNo)
    return ''
  return lotNo.replace(/\r\n|\r|\n/g, ' ')
}

/** 与后台其他页面一致的品号属性选项 */
export const MB005_OPTIONS = [
  { label: '原料', value: '105' },
  { label: '包材', value: '104' },
  { label: '半成品', value: '103' },
  { label: '裸装品', value: '102' },
  { label: '成品', value: '101' },
]
