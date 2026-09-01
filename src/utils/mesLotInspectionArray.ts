export interface InspectionStandardItem {
  label: string
  standard: string
}

export interface ProductionInspectionItem {
  label: string
  value: string
}

export const normalizeInspectionItem = (item: any): InspectionStandardItem => ({
  label: item?.label != null ? String(item.label) : '',
  standard: item?.standard != null ? String(item.standard) : '',
})

export const parseInspectionArrayRaw = (raw?: string): InspectionStandardItem[] => {
  if (!raw?.trim())
    return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed))
      return []
    return parsed.map(normalizeInspectionItem).filter(item => item.label.trim())
  }
  catch {
    return []
  }
}

/** Whether inspection items are maintained (at least one label). */
export const hasMaintainedInspectionArray = (raw?: string) => parseInspectionArrayRaw(raw).length > 0

export const parseProductionInspectionItemArray = (raw?: string): ProductionInspectionItem[] => {
  if (!raw?.trim())
    return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed))
      return []
    return parsed.map(item => ({
      label: item?.label != null ? String(item.label) : '',
      value: item?.value != null ? String(item.value) : '',
    })).filter(item => item.label.trim())
  }
  catch {
    return []
  }
}

export const buildProductionInspectionItems = (
  standards: InspectionStandardItem[],
  saved?: ProductionInspectionItem[],
): ProductionInspectionItem[] => {
  const valueMap = new Map(saved?.map(item => [item.label, item.value]) ?? [])
  return standards.map(item => ({
    label: item.label,
    value: valueMap.get(item.label) ?? '',
  }))
}

export const formatBcpLotCodes = (raw?: string) => {
  if (!raw?.trim())
    return ''
  try {
    const list = JSON.parse(raw) as Array<{ lotCode?: string, itemCode?: string, md003?: string }>
    if (!Array.isArray(list))
      return ''
    return list
      .map(item => String(item.lotCode ?? '').trim())
      .filter(Boolean)
      .join(',')
  }
  catch {
    return ''
  }
}

const SHIFT_LABELS: Record<string, string> = {
  0: '\u767D\u73ED',
  1: '\u591C\u73ED',
}

export const formatShiftText = (value?: number | string) => {
  const shift = String(value ?? '')
  return SHIFT_LABELS[shift] ?? (shift || '-')
}
