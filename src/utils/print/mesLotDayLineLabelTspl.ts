/**
 * 生产批班次标签：100×70 / 100×80，TSPL 表格版式（对齐现场实物标签）。
 * 布局：左二维码(工单号) + 客户/产品代码 + 右二维码；下接产品名称、日期/批号、规格/数量、净重/称重人。
 *
 * 蓝牙限制范围：输出为 TSPL 指令，仅供经典蓝牙 TSPL 机（得力 / 佳博 / TSC 等）使用；
 * 精臣（Niimbot）不解析 TSPL，不能走此模板。
 */

export type MesLotDayLineLabelSize = '100x70' | '100x80'

export interface MesLotDayLineLabelData {
  /** 工单号 / 生产批，左二维码内容 */
  workOrderNo?: string
  customerName?: string
  itemCode?: string
  itemName?: string
  /** 生产日期，建议 YYYY.MM.DD */
  workDate?: string
  lotCode?: string
  spec?: string
  quantity?: string | number
  netWeight?: string | number
  weigher?: string
  /** 右二维码内容，默认产品代码 */
  rightQrContent?: string
}

export interface MesLotDayLineLabelPrintOptions {
  widthMm: number
  heightMm: number
  gapMm?: number
  density?: number
  speed?: number
  dotsPerMm?: number
}

const CHINESE_FONT = 'TSS24.BF2'

const SIZE_PRESETS: Record<MesLotDayLineLabelSize, { widthMm: number, heightMm: number }> = {
  '100x70': { widthMm: 100, heightMm: 70 },
  '100x80': { widthMm: 100, heightMm: 80 },
}

export function resolveLabelSize(size: MesLotDayLineLabelSize) {
  return SIZE_PRESETS[size] || SIZE_PRESETS['100x70']
}

function sanitizeTspl(value: string) {
  return value.replace(/["\\\r\n]/g, '').trim()
}

function textOf(value: unknown) {
  return String(value ?? '').trim()
}

function align8(dots: number) {
  return Math.max(0, dots - (dots % 8))
}

function charDots(char: string, scale: number) {
  return (char.charCodeAt(0) > 255 ? 24 : 12) * scale
}

function textDots(text: string, scale: number) {
  return Array.from(text).reduce((sum, char) => sum + charDots(char, scale), 0)
}

function clipText(text: string, maxWidth: number, scale: number) {
  const suffix = '...'
  let used = textDots(suffix, scale)
  let result = ''
  for (const char of Array.from(text)) {
    const next = used + charDots(char, scale)
    if (next > maxWidth)
      break
    result += char
    used = next
  }
  return result ? `${result}${suffix}` : suffix
}

function wrapText(text: string, maxWidth: number, scale: number, maxLines: number) {
  const chars = Array.from(text)
  if (!chars.length || maxWidth <= 0 || maxLines <= 0)
    return []
  const lines: string[] = []
  let current = ''
  let width = 0
  for (let index = 0; index < chars.length; index += 1) {
    const char = chars[index]
    const charWidth = charDots(char, scale)
    if (current && width + charWidth > maxWidth) {
      if (lines.length >= maxLines - 1) {
        lines.push(clipText(`${current}${chars.slice(index).join('')}`, maxWidth, scale))
        return lines
      }
      lines.push(current)
      current = char
      width = charWidth
      continue
    }
    current += char
    width += charWidth
  }
  if (current)
    lines.push(width > maxWidth ? clipText(current, maxWidth, scale) : current)
  return lines.slice(0, maxLines)
}

function textCommand(x: number, y: number, scale: number, content: string) {
  return `TEXT ${align8(x)},${y},"${CHINESE_FONT}",0,${scale},${scale},"${content}"`
}

function boxCommand(left: number, top: number, right: number, bottom: number, stroke: number) {
  return `BOX ${left},${top},${right},${bottom},${stroke}`
}

function appendCenteredText(
  commands: string[],
  text: string,
  cellLeft: number,
  cellTop: number,
  cellWidth: number,
  cellHeight: number,
  scale: number,
  lineGap = 2,
  align: 'left' | 'center' = 'left',
) {
  const content = sanitizeTspl(text)
  if (!content || cellWidth <= 16 || cellHeight <= 8)
    return
  const fontHeight = 24 * scale
  const maxWidth = Math.max(cellWidth - 16, fontHeight)
  const maxLines = Math.max(1, Math.floor((cellHeight - 8 + lineGap) / (fontHeight + lineGap)))
  const lines = wrapText(content, maxWidth, scale, maxLines)
  if (!lines.length)
    return
  const blockHeight = lines.length * fontHeight + (lines.length - 1) * lineGap
  let cursorY = cellTop + Math.max(0, Math.floor((cellHeight - blockHeight) / 2))
  lines.forEach((line) => {
    const lineWidth = Math.min(textDots(line, scale), maxWidth)
    const rawX = align === 'center'
      ? cellLeft + Math.max(8, Math.floor((cellWidth - lineWidth) / 2))
      : cellLeft + 8
    commands.push(textCommand(rawX, cursorY, scale, line))
    cursorY += fontHeight + lineGap
  })
}

function appendLeftText(
  commands: string[],
  label: string,
  value: string,
  cellLeft: number,
  cellTop: number,
  cellWidth: number,
  cellHeight: number,
  scale = 1,
) {
  const labelText = sanitizeTspl(label)
  const valueText = sanitizeTspl(value)
  const fontHeight = 24 * scale
  const y = cellTop + Math.max(4, Math.floor((cellHeight - fontHeight) / 2))
  const labelWidth = textDots(labelText, scale)
  commands.push(textCommand(cellLeft + 8, y, scale, labelText))
  if (!valueText)
    return
  const valueMax = Math.max(cellWidth - labelWidth - 24, fontHeight)
  const lines = wrapText(valueText, valueMax, scale, Math.max(1, Math.floor(cellHeight / fontHeight)))
  let cursorY = y
  lines.forEach((line) => {
    commands.push(textCommand(cellLeft + 8 + labelWidth + 4, cursorY, scale, line))
    cursorY += fontHeight + 2
  })
}

/**
 * 生成生产标签 TSPL 指令。单位换算按 203dpi（8 dots/mm）。
 */
export function buildMesLotDayLineLabelCommand(
  data: MesLotDayLineLabelData,
  options: MesLotDayLineLabelPrintOptions,
) {
  const dotsPerMm = options.dotsPerMm || 8
  const pageW = align8(Math.round(options.widthMm * dotsPerMm)) || 8
  const pageH = Math.round(options.heightMm * dotsPerMm)
  const gapMm = options.gapMm ?? 2
  const density = options.density ?? 8
  const speed = options.speed ?? 4
  const stroke = 2
  const margin = 16
  const left = margin
  const top = margin
  const right = pageW - margin
  const bottom = pageH - margin
  const tableW = right - left
  const tableH = bottom - top

  // 行高：表头区 + 产品名称 + 三行双列
  const headerH = Math.round(tableH * 0.32)
  const nameH = Math.round(tableH * 0.2)
  const splitH = Math.floor((tableH - headerH - nameH) / 3)
  const rowHeights = [headerH, nameH, splitH, splitH, tableH - headerH - nameH - splitH * 2]

  const midX = left + Math.floor(tableW / 2)
  const workOrderNo = textOf(data.workOrderNo)
  const itemCode = textOf(data.itemCode)
  const leftQr = sanitizeTspl(workOrderNo || itemCode || '-')
  const rightQr = sanitizeTspl(textOf(data.rightQrContent) || itemCode || workOrderNo || '-')

  const headerBottom = top + rowHeights[0]
  const nameBottom = headerBottom + rowHeights[1]
  const dateBottom = nameBottom + rowHeights[2]
  const specBottom = dateBottom + rowHeights[3]
  const weightBottom = specBottom + rowHeights[4]

  // 表头：左二维码列 / 中间字段 / 右二维码列
  const qrColW = Math.round(tableW * 0.22)
  const leftQrRight = left + qrColW
  const rightQrLeft = right - qrColW
  const qrSize = Math.min(29 * 5, headerH - 36, qrColW - 24)
  const leftQrX = align8(left + Math.floor((qrColW - qrSize) / 2))
  const leftQrY = top + 8
  const rightQrX = align8(rightQrLeft + Math.floor((qrColW - qrSize) / 2))
  const rightQrY = top + Math.max(8, Math.floor((headerH - qrSize) / 2))
  const midTop = top
  const midMid = top + Math.floor(headerH / 2)

  const commands = [
    `SIZE ${options.widthMm} mm,${options.heightMm} mm`,
    `GAP ${gapMm} mm,0 mm`,
    'DIRECTION 1',
    'REFERENCE 0,0',
    'OFFSET 0 mm',
    `DENSITY ${density}`,
    `SPEED ${speed}`,
    'CLS',
    'CODEPAGE 936',
    // 外框与表头分区
    boxCommand(left, top, right, weightBottom, stroke),
    boxCommand(left, top, leftQrRight, headerBottom, stroke),
    boxCommand(leftQrRight, top, rightQrLeft, headerBottom, stroke),
    boxCommand(rightQrLeft, top, right, headerBottom, stroke),
    boxCommand(leftQrRight, midTop, rightQrLeft, midMid, stroke),
    boxCommand(leftQrRight, midMid, rightQrLeft, headerBottom, stroke),
    // 产品名称行
    boxCommand(left, headerBottom, right, nameBottom, stroke),
    // 双列三行
    boxCommand(left, nameBottom, midX, dateBottom, stroke),
    boxCommand(midX, nameBottom, right, dateBottom, stroke),
    boxCommand(left, dateBottom, midX, specBottom, stroke),
    boxCommand(midX, dateBottom, right, specBottom, stroke),
    boxCommand(left, specBottom, midX, weightBottom, stroke),
    boxCommand(midX, specBottom, right, weightBottom, stroke),
  ]

  if (leftQr)
    commands.push(`QRCODE ${leftQrX},${leftQrY},M,4,A,0,"${leftQr}"`)
  appendCenteredText(
    commands,
    '工单号',
    left,
    leftQrY + qrSize,
    qrColW,
    headerBottom - (leftQrY + qrSize),
    1,
    2,
    'center',
  )

  appendLeftText(
    commands,
    '客户:',
    textOf(data.customerName),
    leftQrRight,
    midTop,
    rightQrLeft - leftQrRight,
    midMid - midTop,
    1,
  )
  appendLeftText(
    commands,
    '产品代码:',
    itemCode,
    leftQrRight,
    midMid,
    rightQrLeft - leftQrRight,
    headerBottom - midMid,
    1,
  )

  if (rightQr)
    commands.push(`QRCODE ${rightQrX},${rightQrY},M,5,A,0,"${rightQr}"`)

  appendLeftText(
    commands,
    '产品名称:',
    textOf(data.itemName),
    left,
    headerBottom,
    tableW,
    rowHeights[1],
    1,
  )
  appendLeftText(
    commands,
    '生产日期:',
    textOf(data.workDate),
    left,
    nameBottom,
    midX - left,
    rowHeights[2],
    1,
  )
  appendLeftText(
    commands,
    '批号:',
    textOf(data.lotCode),
    midX,
    nameBottom,
    right - midX,
    rowHeights[2],
    1,
  )
  appendLeftText(
    commands,
    '规格:',
    textOf(data.spec),
    left,
    dateBottom,
    midX - left,
    rowHeights[3],
    1,
  )
  appendLeftText(
    commands,
    '数量:',
    textOf(data.quantity ?? '1'),
    midX,
    dateBottom,
    right - midX,
    rowHeights[3],
    1,
  )
  appendLeftText(
    commands,
    '净重:',
    textOf(data.netWeight),
    left,
    specBottom,
    midX - left,
    rowHeights[4],
    1,
  )
  appendLeftText(
    commands,
    '称重人:',
    textOf(data.weigher),
    midX,
    specBottom,
    right - midX,
    rowHeights[4],
    1,
  )

  commands.push('PRINT 1')
  return `${commands.join('\r\n')}\r\n`
}
