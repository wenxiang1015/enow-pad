import Big from 'big.js'

type NumericInput = Big.BigSource

/** 是否为数字（与后台 test.isNumeric 一致） */
export function isNumeric(value: unknown): boolean {
  if (value === null || value === undefined || value === '')
    return false
  return /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(String(value).trim())
}

function toBig(value: NumericInput): Big {
  return new Big(value)
}

function zeroBig(): Big {
  return new Big(0)
}

/** 加法 */
export function add(num1: unknown, num2: unknown): Big {
  if (isNumeric(num1) && isNumeric(num2))
    return toBig(num1).plus(toBig(num2))
  return zeroBig()
}

/** 减法 */
export function subtract(num1: unknown, num2: unknown): Big {
  if (isNumeric(num1) && isNumeric(num2))
    return toBig(num1).minus(toBig(num2))
  return zeroBig()
}

/** 乘法 */
export function multiply(num1: unknown, num2: unknown): Big {
  if (isNumeric(num1) && isNumeric(num2))
    return toBig(num1).times(toBig(num2))
  return zeroBig()
}

/** 除法 */
export function divide(num1: unknown, num2: unknown): Big {
  if (isNumeric(num1) && isNumeric(num2) && Number(num2) > 0)
    return toBig(num1).div(toBig(num2))
  return zeroBig()
}

/** 转百分比 */
export function toPercent(point: unknown): string | undefined {
  if (point) {
    const str = Number(point).toFixed(2)
    return `${str}%`
  }
}

/** 固定小数位（与后台 fixedNumber 一致） */
export function fixedNumber(number: unknown, digits = 2): string | undefined {
  if (number)
    return Number(number).toFixed(digits)
}

/** 向下截断（与后台 toRound 一致） */
export function toRound(number: unknown, digits = 2): Big | undefined {
  if (number)
    return toBig(number).round(digits, Big.roundDown)
}

/** 页面展示用：把数字保留指定位小数，不改变原始数值 */
export function formatDisplayNumber(value: unknown, digits = 2): string {
  if (value === null || value === undefined || value === '')
    return '-'
  if (!isNumeric(value))
    return String(value)
  return toBig(value).round(digits).toFixed(digits)
}

/** 时长展示为小时 */
export function formatDurationHours(value: unknown, digits = 2): string {
  if (!isNumeric(value) || Number(value) <= 0)
    return '-'
  return `${formatDisplayNumber(value, digits)}h`
}
