/**
 * utils/h5Print - 半成品标签 100x70 mm（H5）。
 * 版式对齐现场 Excel 模板；顶部左右二维码暂不绘制。
 */

import { canvasToPrinterCommand, mmToPx } from '@/utils/h5Print/h5PrintCanvas'
import {
  ensurePrinterReady,
  loadPrinterConfig,
  printLabelImage,
  resolvePrinterLanguage,
  type EnsurePrinterOptions,
  type H5PrinterConfig,
} from '@/utils/h5Print/h5PrintClient'

export interface SemiFinishedLabelData {
  /** 产品名称 */
  itemName?: string
  /** 物料代码 */
  itemCode?: string
  /** 批号 */
  lotCode?: string
  /** 容器皮重 kg */
  tareWeightKg?: string | number
  /** 净重 kg */
  netWeightKg?: string | number
  /** 桶数，如 1/3 */
  barrelCount?: string
  /** 生产日期 */
  productionDate?: string
  /** 储存条件 */
  storageCondition?: string
  /** 有效日期 */
  expiryDate?: string
  /** 检验状态 */
  inspectionStatus?: string
}

const LABEL_WIDTH_MM = 100
const LABEL_HEIGHT_MM = 70

function textOf(value: unknown) {
  if (value === null || value === undefined)
    return ''
  return String(value).trim()
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx)
    throw new Error('当前环境不支持画布打印')
  return { canvas, ctx }
}

function drawCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  font: string,
  color = '#000000',
) {
  ctx.save()
  ctx.fillStyle = color
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const maxWidth = Math.max(8, width - 4)
  ctx.fillText(text || '', x + width / 2, y + height / 2, maxWidth)
  ctx.restore()
}

function drawWrappedValue(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  fontPx: number,
  color = '#000000',
) {
  const value = text || ''
  ctx.save()
  ctx.fillStyle = color
  ctx.font = `${fontPx}px "Microsoft YaHei","微软雅黑","SimHei",sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const padding = 4
  const maxWidth = Math.max(8, width - padding * 2)
  if (!value) {
    ctx.restore()
    return
  }
  if (ctx.measureText(value).width <= maxWidth) {
    ctx.fillText(value, x + padding, y + height / 2, maxWidth)
    ctx.restore()
    return
  }
  const lines: string[] = []
  let current = ''
  for (const ch of value) {
    const next = current + ch
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current)
      current = ch
    }
    else {
      current = next
    }
  }
  if (current)
    lines.push(current)
  const lineHeight = fontPx + 2
  const maxLines = Math.max(1, Math.floor((height - 4) / lineHeight))
  const shown = lines.slice(0, maxLines)
  const startY = y + (height - shown.length * lineHeight) / 2 + lineHeight / 2
  shown.forEach((line, index) => {
    ctx.fillText(line, x + padding, startY + index * lineHeight, maxWidth)
  })
  ctx.restore()
}

function strokeRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, lineWidth: number) {
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = lineWidth
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
}

/**
 * 绘制半成品标签到 Canvas（暂不画顶部二维码）。
 */
export function drawSemiFinishedLabel(
  data: SemiFinishedLabelData,
  dpi = 203,
) {
  const widthMm = LABEL_WIDTH_MM
  const heightMm = LABEL_HEIGHT_MM
  const w = mmToPx(widthMm, dpi)
  const h = mmToPx(heightMm, dpi)
  const px = (mm: number) => mmToPx(mm, dpi)
  const { canvas, ctx } = createCanvas(w, h)

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)

  const marginX = px(2)
  const titleTop = px(1.5)
  const titleH = px(8)
  // 左右二维码位暂留空白，标题居中
  drawCenteredText(
    ctx,
    '半成品标签',
    marginX,
    titleTop,
    w - marginX * 2,
    titleH,
    `bold ${px(5.2)}px "Microsoft YaHei","微软雅黑","SimHei",sans-serif`,
  )

  const tableTop = titleTop + titleH
  const tableBottom = h - px(2)
  const tableLeft = marginX
  const tableWidth = w - marginX * 2
  const tableHeight = tableBottom - tableTop
  const rowH = tableHeight / 6
  const labelW = px(22)
  const midW = tableWidth / 2
  const lineW = Math.max(1, px(0.35))
  const labelFont = `${px(3.2)}px "Microsoft YaHei","微软雅黑","SimHei",sans-serif`
  const valueFontPx = px(3.4)
  const red = '#d4380d'

  const rows: Array<{
    type: 'full' | 'split'
    leftLabel: string
    leftValue: string
    leftColor?: string
    rightLabel?: string
    rightValue?: string
    rightColor?: string
  }> = [
    {
      type: 'full',
      leftLabel: '产 品 名 称',
      leftValue: textOf(data.itemName),
    },
    {
      type: 'split',
      leftLabel: '物 料 代 码',
      leftValue: textOf(data.itemCode),
      rightLabel: '批 号',
      rightValue: textOf(data.lotCode),
    },
    {
      type: 'split',
      leftLabel: '容器皮重 kg',
      leftValue: textOf(data.tareWeightKg),
      leftColor: red,
      rightLabel: '净 重 kg',
      rightValue: textOf(data.netWeightKg),
      rightColor: red,
    },
    {
      type: 'split',
      leftLabel: '桶 数 N/N',
      leftValue: textOf(data.barrelCount),
      leftColor: red,
      rightLabel: '生 产 日 期',
      rightValue: textOf(data.productionDate),
    },
    {
      type: 'split',
      leftLabel: '储 存 条 件',
      leftValue: textOf(data.storageCondition),
      rightLabel: '有 效 日 期',
      rightValue: textOf(data.expiryDate),
    },
    {
      type: 'full',
      leftLabel: '检 验 状 态',
      leftValue: textOf(data.inspectionStatus),
      leftColor: red,
    },
  ]

  rows.forEach((row, index) => {
    const y = tableTop + rowH * index
    strokeRect(ctx, tableLeft, y, tableWidth, rowH, lineW)
    if (row.type === 'full') {
      strokeRect(ctx, tableLeft, y, labelW, rowH, lineW)
      drawCenteredText(ctx, row.leftLabel, tableLeft, y, labelW, rowH, labelFont, row.leftColor || '#000')
      drawWrappedValue(ctx, row.leftValue, tableLeft + labelW, y, tableWidth - labelW, rowH, valueFontPx)
      return
    }
    const rightX = tableLeft + midW
    strokeRect(ctx, tableLeft, y, labelW, rowH, lineW)
    strokeRect(ctx, tableLeft + labelW, y, midW - labelW, rowH, lineW)
    strokeRect(ctx, rightX, y, labelW, rowH, lineW)
    strokeRect(ctx, rightX + labelW, y, midW - labelW, rowH, lineW)
    drawCenteredText(ctx, row.leftLabel, tableLeft, y, labelW, rowH, labelFont, row.leftColor || '#000')
    drawWrappedValue(ctx, row.leftValue, tableLeft + labelW, y, midW - labelW, rowH, valueFontPx)
    drawCenteredText(ctx, row.rightLabel || '', rightX, y, labelW, rowH, labelFont, row.rightColor || '#000')
    drawWrappedValue(ctx, row.rightValue || '', rightX + labelW, y, midW - labelW, rowH, valueFontPx)
  })

  return canvas
}

export function buildSemiFinishedLabelCommand(
  data: SemiFinishedLabelData,
  options?: Partial<H5PrinterConfig>,
) {
  const config = { ...loadPrinterConfig(), ...options }
  const dpi = Number(config.dpi) || 203
  const language = resolvePrinterLanguage({ ...config, language: config.language || 'pplb' })
  const canvas = drawSemiFinishedLabel(data, dpi)
  return canvasToPrinterCommand(canvas, LABEL_WIDTH_MM, LABEL_HEIGHT_MM, dpi, language)
}

/**
 * 打印一张 100x70 半成品标签（H5 + C-Lodop）。
 * 现场 CP-2140M 走 PPLB 驱动画图，不发送原始画线指令。
 */
export async function printSemiFinishedLabel(
  data: SemiFinishedLabelData,
  options?: EnsurePrinterOptions,
) {
  const ready = await ensurePrinterReady({
    ...options,
    widthMm: LABEL_WIDTH_MM,
    heightMm: LABEL_HEIGHT_MM,
    language: 'pplb',
  })
  const canvas = drawSemiFinishedLabel(data, Number(ready.dpi) || 203)
  return printLabelImage('半成品标签打印', canvas, {
    ...ready,
    widthMm: LABEL_WIDTH_MM,
    heightMm: LABEL_HEIGHT_MM,
  })
}
