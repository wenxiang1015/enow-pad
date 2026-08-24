import type { ApiResult } from '@/types/common/apiResult'
import type { MaterialInspectionItem, QcMaterialRecord } from '@/types/qc/materialRecord'
import type { SimpleFileItem } from '@/types/common/simpleFileItem'
import http from '@/utils/request'

export function parseJsonArray<T>(value?: string): T[] {
  if (!value)
    return []
  try {
    const list = JSON.parse(value)
    return Array.isArray(list) ? list : []
  }
  catch {
    return []
  }
}

export function parseImgs(value?: string): SimpleFileItem[] {
  return parseJsonArray<SimpleFileItem>(value)
}

export function mergeDetailToItemArray(items: MaterialInspectionItem[], detailList: any[]) {
  for (const item of items) {
    const matched = detailList.filter(i => item.code === i.jcxmCode || item.title === i.jcxm)
    if (matched.length) {
      if (!item.result && matched[0].testValue)
        item.result = matched[0].testValue
      if (!item.conclusion && matched[0].jyResult)
        item.conclusion = matched[0].jyResult
    }
  }
  return items
}

export function mergeItemArrayPreserveResults(
  newItems: MaterialInspectionItem[],
  oldItems: MaterialInspectionItem[],
) {
  for (const item of newItems) {
    const matched = oldItems.filter(i => item.code === i.code || item.title === i.title)
    if (matched.length) {
      if (matched[0].result != null && matched[0].result !== '')
        item.result = matched[0].result
      if (matched[0].conclusion != null && matched[0].conclusion !== '')
        item.conclusion = matched[0].conclusion
      if (matched[0].frequency != null && matched[0].frequency !== '')
        item.frequency = matched[0].frequency
    }
  }
  return newItems
}

export async function loadStandardItemArray(itemName?: string, itemCode?: string) {
  let res = await http.get(`/qc/qcMaterialTest/${itemName}`) as ApiResult<{ inspectionItems?: string }>
  if (!(res.code === 200 && res.data?.inspectionItems) && itemCode && itemCode !== itemName) {
    res = await http.get(`/qc/qcMaterialTest/${itemCode}`) as ApiResult<{ inspectionItems?: string }>
  }
  if (res.code === 200 && res.data?.inspectionItems) {
    const parsed = JSON.parse(res.data.inspectionItems) as MaterialInspectionItem[]
    return parsed
      .filter(i => !['microbial_detection', 'microbial_detection_mold'].includes(i.code || ''))
      .map(item => ({
        ...item,
        result: null,
        conclusion: null,
      }))
  }
  return []
}

export async function loadItemArrayFromLegacy(record: QcMaterialRecord) {
  const items = await loadStandardItemArray(record.itemName, record.itemCode)
  const detailList = await http.get('/qc/materialRecordDetail/all', {
    materialTestRecordId: record.id,
  }) as any[]
  const details = Array.isArray(detailList) ? detailList : []
  return mergeDetailToItemArray(items, details)
}

export async function loadMaterialRecordItemArray(record: QcMaterialRecord) {
  if (record.itemArray)
    return parseJsonArray<MaterialInspectionItem>(record.itemArray)
  return loadItemArrayFromLegacy(record)
}
