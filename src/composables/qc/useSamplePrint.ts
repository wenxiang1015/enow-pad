import type { QcSample } from '@/types/qc/sample'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  ensureNativePrinterConnected,
  printSampleLabelPagesNative,
  readImageFileAsBase64,
  type SamplePrintLabelElement,
  type SamplePrintLabelPage,
} from '@/utils/printer/sampleLabelNativePrint'
import {
  factoryOptions,
  getPrintLabel,
  getRowLyTypeText,
  mb005Options,
  parseInspectionArray,
  preSampleLabel,
  sampleItemUnit,
  type InspectionArrayItem,
} from '@/utils/qc/sampleInspection'
import { getOptionsLabel } from '@/utils/tools'

const LABEL_WIDTH_MM = 70
const LABEL_HEIGHT_MM = 50
/** 宽高固定，超出时自动缩小 */
const LINE_MODE_SHRINK = 6
/** 宽度固定，高度自适应 */
const LINE_MODE_AUTO_HEIGHT = 2

function textElement(
  value: string,
  x: number,
  y: number,
  width: number,
  height: number,
  fontSize: number,
  textAlignHorizontal = 0,
  lineMode = LINE_MODE_SHRINK,
): SamplePrintLabelElement {
  return {
    type: 'text',
    params: {
      x,
      y,
      width,
      height,
      value,
      fontSize,
      rotate: 0,
      lineMode,
      lineSpace: 0,
      letterSpace: 0,
      textAlignHorizontal,
      textAlignVertical: 1,
      bold: 0,
    },
  }
}

function imageElement(
  imageData: string,
  x: number,
  y: number,
  width: number,
  height: number,
): SamplePrintLabelElement {
  return {
    type: 'image',
    params: {
      imageData,
      x,
      y,
      width,
      height,
      rotate: 0,
    },
  }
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

function buildData(
  o: QcSample,
  label: string,
  nums: number,
  qrImageBase64: string,
  supplierCode?: string,
  row?: InspectionArrayItem,
): SamplePrintLabelPage {
  const mb005 = o.mb005 || ''
  /** 裸装品保持原布局（含 mes批 + 取样人右对齐） */
  const isNaked = mb005 === '102'
  const lyTypeText = label === '留样' && ['101', '102'].includes(mb005) ? getRowLyTypeText(row) : ''
  const unitText = ['101', '102', '104'].includes(mb005) ? 'pcs' : 'g'
  const showGjFlag = ['105', '108'].includes(mb005) || o.gjFlag === 1
  const gjFlagText = showGjFlag
    ? `(关键原料 ${o.gjFlag === 1 ? '☑' : '□'}是 ${o.gjFlag === 1 ? '□' : '☑'}否)`
    : ''
  const flagText = `${gjFlagText}${o.gzFlag === 1 ? '(贵重原料)' : ''}`
  const itemNameFontSize = ['105', '104', '107', '108', '109'].includes(mb005) ? 2.4 : 2
  const samplerText = `取样人/日期:${o.createBy}/${dayjs(o.createTime).format('YYYY-MM-DD')}`

  const elements: SamplePrintLabelElement[] = [
    imageElement(qrImageBase64, 1, 1, 15, 15),
    textElement(
      `${getOptionsLabel(mb005Options, mb005)}标签(质量专用)`,
      17,
      2,
      52,
      4,
      3,
      1,
    ),
    textElement(
      `${label}用${nums}${unitText}${flagText}`,
      17,
      7,
      52,
      3.5,
      2.4,
    ),
    textElement(
      `品名/规格:${o.itemName}${o.spec ? `(${o.spec})` : ''}`,
      1,
      16,
      68,
      5,
      itemNameFontSize,
      0,
      LINE_MODE_AUTO_HEIGHT,
    ),
    textElement(`代码:${o.itemCode}`, 1, 25, 28, 3.5, 2.4),
    textElement(`批号:${o.lotCode}`, 1, 30, 28, 3.5, 2.4),
    textElement(`有效期:${o.ineffectiveDate || ''}`, 1, 35, 28, 3.5, 2.4),
    textElement(
      `储存条件:${o.ccTj || ''}`,
      1,
      lyTypeText ? 42 : 45,
      68,
      lyTypeText ? 3.5 : 4,
      2.2,
    ),
  ]
  if (lyTypeText) {
    elements.push(textElement(lyTypeText, 1, 46, 68, 3.5, 2.4, 1))
  }

  if (o.docNo) {
    elements.push(textElement(`${preSampleLabel(mb005)}单号:${o.docNo}`, 30, 25, 39, 3.5, 2.4))
  }
  if (o.arrivedNums) {
    const batchUnit = ['103', '105', '108'].includes(mb005) ? 'kg' : ''
    elements.push(textElement(`批量:${o.arrivedNums}${batchUnit}`, 30, 30, 39, 3.5, 2.4))
  }
  if (['101', '102', '103'].includes(mb005)) {
    elements.push(textElement(
      `生产企业:${getOptionsLabel(factoryOptions, o.factory || '')}`,
      30,
      35,
      39,
      3.5,
      2.4,
    ))
  }
  // 原料/预制原料：文案改为生产商，取值仍为供应商编码
  if (['105', '108'].includes(mb005) && supplierCode) {
    elements.push(textElement(`生产商:${supplierCode}`, 30, 35, 39, 3.5, 2.2))
  }

  const samplerY = lyTypeText ? 38 : 40
  if (isNaked) {
    if (o.lotNo) {
      elements.push(textElement(`mes批:${o.lotNo}`, 1, samplerY, 28, 3.5, 2.1))
    }
    elements.push(textElement(samplerText, 35, samplerY, 34, 3.5, 2.4))
  }
  else {
    // 去掉订单号/mes号后，取样人左对齐
    elements.push(textElement(samplerText, 1, samplerY, 68, 3.5, 2.4))
  }

  return buildPage(elements)
}

function buildQyData(o: QcSample): SamplePrintLabelPage {
  const elements: SamplePrintLabelElement[] = [
    textElement('取样标签(质量专用)', 1, 5, 68, 4, 3, 1),
    textElement(
      `品名${o.itemName}`,
      1,
      16,
      68,
      5,
      2.1,
      0,
      LINE_MODE_AUTO_HEIGHT,
    ),
    textElement(`品号${o.itemCode}`, 1, 25, 28, 4, 3),
    textElement(`批号${o.lotCode}`, 1, 35, 28, 4, 3),
    textElement(
      `取样量${o.nums || 0}${sampleItemUnit(o.mb005)}`,
      1,
      45,
      28,
      4,
      3,
    ),
    textElement(
      `取样人/日期:${o.createBy}/${dayjs(o.createTime).format('YYYY-MM-DD')}`,
      30,
      45,
      39,
      4,
      3,
    ),
  ]
  if (o.spec) {
    elements.push(textElement(`规格${o.spec}`, 30, 25, 39, 4, 3))
  }
  return buildPage(elements)
}

export function useSamplePrint() {
  const toast = useGlobalToast()
  const quantity = ref(1)

  const ensurePrinterConnected = async (): Promise<boolean> => {
    return ensureNativePrinterConnected()
  }

  const downloadImage = async (url: string) => {
    const fileRes = await uni.downloadFile({ url })
    return fileRes.tempFilePath
  }

  const buildPrintPages = async (
    sample: QcSample,
    supplierCode?: string,
    labelFilter?: string,
  ): Promise<SamplePrintLabelPage[] | null> => {
    const connected = await ensurePrinterConnected()
    if (!connected) {
      toast.error('打印机未连接')
      return null
    }
    if (!sample.qrCode) {
      toast.error('缺少二维码，无法打印')
      return null
    }
    const tempFilePath = await downloadImage(sample.qrCode)
    const qrImageBase64 = await readImageFileAsBase64(tempFilePath)
    const printDataArray: SamplePrintLabelPage[] = []
    const rows = parseInspectionArray(sample)
    for (const row of rows) {
      if (labelFilter && row.label !== labelFilter) {
        continue
      }
      const labelNums = Number(row.labelNums) || 0
      if (labelNums > 0) {
        for (let i = 0; i < labelNums; i++) {
          printDataArray.push(buildData(sample, getPrintLabel(row), Number(row.nums) || 0, qrImageBase64, supplierCode, row))
        }
      }
    }
    if (!labelFilter && sample.qyLabelNums) {
      printDataArray.push(buildQyData(sample))
    }
    return printDataArray
  }

  const printPages = async (printDataArray: SamplePrintLabelPage[]) => {
    if (!printDataArray.length) {
      toast.error('无打印张数!')
      return
    }
    toast.success('开始打印')
    try {
      await printSampleLabelPagesNative(printDataArray, quantity.value)
    }
    catch (error) {
      const message = error instanceof Error ? error.message : '打印失败'
      toast.error(message)
    }
  }

  const printSampleLabels = async (sample: QcSample, supplierCode?: string) => {
    const printDataArray = await buildPrintPages(sample, supplierCode)
    if (!printDataArray) {
      return
    }
    await printPages(printDataArray)
  }

  const printSampleLabelsByType = async (sample: QcSample, label: string, supplierCode?: string) => {
    const printDataArray = await buildPrintPages(sample, supplierCode, label)
    if (!printDataArray) {
      return
    }
    await printPages(printDataArray)
  }

  return {
    ensurePrinterConnected,
    printSampleLabels,
    printSampleLabelsByType,
  }
}
