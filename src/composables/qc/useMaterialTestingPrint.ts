import type { ApiResult } from '@/types/common/apiResult'
import type {
  QcMaterialTesting,
  QcMaterialTestTmText,
  QcMaterialTestXrxText,
} from '@/types/qc/materialTesting'
import type { MaterialTestingLabelContent } from '@/utils/printer/materialTestingLabelNativePrint'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  buildMaterialTestingLabelPage,

} from '@/utils/printer/materialTestingLabelNativePrint'
import {
  ensureNativePrinterConnected,
  printSampleLabelPagesNative,
} from '@/utils/printer/sampleLabelNativePrint'
import http from '@/utils/request'

/** 从相容性 text JSON 中取出测试项目名称（与 record 页 dataArray.project 一致） */
function extractXrxProjects(text?: string | null): string[] {
  if (!text)
    return []
  try {
    const parsed = JSON.parse(text) as QcMaterialTestXrxText
    const dataArray = parsed?.dataArray
    if (!Array.isArray(dataArray) || !dataArray.length)
      return []
    return dataArray.map((group) => {
      const project = String(group?.project || '').trim()
      return project || '-'
    })
  }
  catch {
    return []
  }
}

/** 从涂抹 text JSON 中取出温度（与 record 页 dataArray.temperature 一致） */
function extractTmTemperatures(text?: string | null): string[] {
  if (!text)
    return []
  try {
    const parsed = JSON.parse(text) as QcMaterialTestTmText
    const dataArray = parsed?.dataArray
    if (!Array.isArray(dataArray) || !dataArray.length)
      return []
    return dataArray.map((row) => {
      const temperature = row?.temperature
      if (temperature === undefined || temperature === null || temperature === '')
        return '-'
      return String(temperature).trim() || '-'
    })
  }
  catch {
    return []
  }
}

function needsDetailForPrint(row: QcMaterialTesting): boolean {
  if (row.type === 'xrx')
    return !extractXrxProjects(row.text).length
  if (row.type === 'tm')
    return !extractTmTemperatures(row.text).length
  return false
}

function buildLabelContent(
  row: QcMaterialTesting,
  temperature?: string,
): MaterialTestingLabelContent {
  return {
    productName: row.productName?.trim() || '-',
    color: row.itemName?.trim() || '-',
    spec: row.spec?.trim() || '-',
    temperature: temperature?.trim() || '-',
  }
}

export function useMaterialTestingPrint() {
  const toast = useGlobalToast()

  const ensurePrinterConnected = async (): Promise<boolean> => {
    return ensureNativePrinterConnected()
  }

  /** 列表行可能无完整 text，相容性/涂抹打印时按需拉取详情 */
  const resolvePrintRow = async (row: QcMaterialTesting): Promise<QcMaterialTesting> => {
    if (!['xrx', 'tm'].includes(String(row.type || '')))
      return row
    if (!needsDetailForPrint(row))
      return row
    if (!row.id)
      return row

    const res = await http.get(`/qc/materialTesting/${row.id}`, undefined, {
      skipLoading: true,
    }) as ApiResult<QcMaterialTesting>
    if (res.code === 200 && res.data)
      return { ...row, ...res.data }
    return row
  }

  const printMaterialTestingLabel = async (row: QcMaterialTesting) => {
    if (!row.id) {
      toast.error('记录ID缺失')
      return
    }

    const connected = await ensurePrinterConnected()
    if (!connected) {
      toast.error('打印机未连接')
      return
    }

    let printRow = row
    try {
      printRow = await resolvePrintRow(row)
    }
    catch {
      // 拉取失败时仍用列表行数据兜底
    }

    let pages = [buildMaterialTestingLabelPage(printRow.id!, buildLabelContent(printRow))]

    // 相容性：按测试项目数量打印多张，二维码相同，温度位打 project
    if (printRow.type === 'xrx') {
      const projects = extractXrxProjects(printRow.text)
      if (projects.length) {
        pages = projects.map(project =>
          buildMaterialTestingLabelPage(printRow.id!, buildLabelContent(printRow, project)),
        )
      }
    }
    // 涂抹：按行数量打印多张，二维码相同，温度位打 temperature
    else if (printRow.type === 'tm') {
      const temperatures = extractTmTemperatures(printRow.text)
      if (temperatures.length) {
        pages = temperatures.map(temperature =>
          buildMaterialTestingLabelPage(printRow.id!, buildLabelContent(printRow, temperature)),
        )
      }
    }

    toast.success(`开始打印（${pages.length}张）`)
    try {
      await printSampleLabelPagesNative(pages, 1)
    }
    catch (error) {
      const message = error instanceof Error ? error.message : '打印失败'
      toast.error(message)
    }
  }

  return {
    ensurePrinterConnected,
    printMaterialTestingLabel,
  }
}
