import type { SamplePrintLabelElement, SamplePrintLabelPage } from '@/utils/printer/sampleLabelNativePrint'

const LABEL_WIDTH_MM = 30
const LABEL_HEIGHT_MM = 15
const CONTENT_HEIGHT = 12.5
const CONTENT_Y = (LABEL_HEIGHT_MM - CONTENT_HEIGHT) / 2
const QR_X = 1.2
const QR_Y = CONTENT_Y
const QR_SIZE = CONTENT_HEIGHT
const TEXT_X = 14.5
const TEXT_Y = CONTENT_Y
const TEXT_WIDTH = 14.3
const TEXT_HEIGHT = CONTENT_HEIGHT
/** 宽度固定，自动换行 */
const LINE_MODE_WRAP = 2
/** 标签右侧最小字号（mm） */
const TEXT_FONT_SIZE = 1.5

export interface MaterialTestingLabelContent {
  /** 品名 */
  productName?: string
  /** 色号/香型 */
  color?: string
  /** 规格 */
  spec?: string
  /** 温度（涂抹按行；相容性为测试项目/条件） */
  temperature?: string
}

function buildPage(elements: SamplePrintLabelElement[]): SamplePrintLabelPage {
  return {
    InitDrawingBoardParam: {
      width: LABEL_WIDTH_MM,
      height: LABEL_HEIGHT_MM,
      rotate: 0,
    },
    elements,
  }
}

function normalizeLine(value?: string | null): string {
  const text = String(value ?? '').trim()
  return text || '-'
}

/** 品名/色号/规格/温度，换行拼接 */
export function formatMaterialTestingLabelText(content: MaterialTestingLabelContent): string {
  return [
    `品名:${normalizeLine(content.productName)}`,
    `色号:${normalizeLine(content.color)}`,
    `规格:${normalizeLine(content.spec)}`,
    `温度:${normalizeLine(content.temperature)}`,
  ].join('\n')
}

/**
 * 物料测试标签：左二维码，右文字。
 * content 传字符串时兼容旧用法（整段作为右侧文案）。
 */
export function buildMaterialTestingLabelPage(
  testingId: number,
  content: string | MaterialTestingLabelContent,
): SamplePrintLabelPage {
  const qrValue = JSON.stringify({ id: testingId })
  const textValue = typeof content === 'string'
    ? (content.trim() || '-')
    : formatMaterialTestingLabelText(content)

  const elements: SamplePrintLabelElement[] = [
    {
      type: 'qrcode',
      params: {
        x: QR_X,
        y: QR_Y,
        width: QR_SIZE,
        height: QR_SIZE,
        value: qrValue,
        rotate: 0,
        codeType: 31,
        ecc: 1,
      },
    },
    {
      type: 'text',
      params: {
        x: TEXT_X,
        y: TEXT_Y,
        width: TEXT_WIDTH,
        height: TEXT_HEIGHT,
        value: textValue,
        fontSize: TEXT_FONT_SIZE,
        rotate: 0,
        lineMode: LINE_MODE_WRAP,
        lineSpace: 0.15,
        letterSpace: 0,
        textAlignHorizontal: 0,
        textAlignVertical: 0,
        bold: 0,
      },
    },
  ]

  return buildPage(elements)
}
