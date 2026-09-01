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
const TEXT_FONT_SIZE = 2.5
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

export function buildMaterialTestingLabelPage(
  testingId: number,
  productName: string,
): SamplePrintLabelPage {
  const qrValue = JSON.stringify({ id: testingId })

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
        value: productName || '-',
        fontSize: TEXT_FONT_SIZE,
        rotate: 0,
        lineMode: LINE_MODE_WRAP,
        lineSpace: 0.2,
        letterSpace: 0,
        textAlignHorizontal: 0,
        textAlignVertical: 1,
        bold: 0,
      },
    },
  ]

  return buildPage(elements)
}
