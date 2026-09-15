import type { ApiResult } from '@/types/common/apiResult'
import type { Stability, StabilityRecordGroup } from '@/types/rd/stability'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { buildMaterialTestingLabelPage } from '@/utils/printer/materialTestingLabelNativePrint'
import {
  ensureNativePrinterConnected,
  printSampleLabelPagesNative,
} from '@/utils/printer/sampleLabelNativePrint'
import { parseJsonArray } from '@/utils/rd/stabilityRecord'
import http from '@/utils/request'

/** 从稳定性 recordArray / cycleRecordArray 取出检测项目（项目名称用于打印物料检测标签） */
function extractStabilityProjects(row: Stability): string[] {
  const groups = [
    ...parseJsonArray<StabilityRecordGroup>(row.recordArray),
    ...parseJsonArray<StabilityRecordGroup>(row.cycleRecordArray),
  ]
  if (!groups.length)
    return []

  return groups.map((group) => {
    const template = String(group?.template || '')
      .replace(/<br \/>/g, '')
      .replace(/\r|\n/g, '')
      .trim()
    return template || '-'
  })
}

function needsDetailForPrint(row: Stability): boolean {
  return !extractStabilityProjects(row).length
}

export function useStabilityPrint() {
  const toast = useGlobalToast()

  const ensurePrinterConnected = async (): Promise<boolean> => {
    return ensureNativePrinterConnected()
  }

  /** 列表行可能不完整含 recordArray，打印前按需拉详情 */
  const resolvePrintRow = async (row: Stability): Promise<Stability> => {
    if (!needsDetailForPrint(row))
      return row
    if (!row.id)
      return row

    const res = await http.get(`/rd/stability/${row.id}`, undefined, {
      skipLoading: true,
    }) as ApiResult<Stability>
    if (res.code === 200 && res.data)
      return { ...row, ...res.data }
    return row
  }

  const printStabilityLabel = async (row: Stability) => {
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
      // 拉取失败时沿用列表行数据打印
    }

    const productName = printRow.productName?.trim() || '-'
    const projects = extractStabilityProjects(printRow)
    // 与后端约定一致：二维码内容为 {"id":xxx}；有检测项目时按项目各打一页，否则产品名为副题
    const pages = projects.length
      ? projects.map(project => buildMaterialTestingLabelPage(printRow.id!, project))
      : [buildMaterialTestingLabelPage(printRow.id!, productName)]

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
    printStabilityLabel,
  }
}
