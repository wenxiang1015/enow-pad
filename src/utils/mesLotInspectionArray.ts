export interface InspectionStandardItem {
  label: string
  standard: string
  upperLimit: string
  lowerLimit: string
  unit: string
}

export interface ProductionInspectionItem {
  label: string
  upperLimit: string
  lowerLimit: string
  value: string
  unit: string
}

/** Align with PC production item maintenance */
export const INSPECTION_UNIT_OPTIONS = ['℃', 'mm', 'g', 'kg', 'ml', '%'] as const

export const normalizeInspectionItem = (item: any): InspectionStandardItem => ({
  label: item?.label != null ? String(item.label) : '',
  standard: item?.standard != null ? String(item.standard) : '',
  upperLimit: item?.upperLimit != null ? String(item.upperLimit) : '',
  lowerLimit: item?.lowerLimit != null ? String(item.lowerLimit) : '',
  unit: item?.unit != null ? String(item.unit) : '',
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
      upperLimit: item?.upperLimit != null ? String(item.upperLimit) : '',
      lowerLimit: item?.lowerLimit != null ? String(item.lowerLimit) : '',
      value: item?.value != null ? String(item.value) : '',
      unit: item?.unit != null ? String(item.unit) : '',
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
  const savedMap = new Map(saved?.map(item => [item.label, item]) ?? [])
  return standards.map((item) => {
    const prev = savedMap.get(item.label)
    return {
      label: item.label,
      upperLimit: prev?.upperLimit ?? item.upperLimit ?? '',
      lowerLimit: prev?.lowerLimit ?? item.lowerLimit ?? '',
      value: prev?.value ?? '',
      unit: prev?.unit ?? item.unit ?? '',
    }
  })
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
  0: '白班',
  1: '夜班',
}

export const formatShiftText = (value?: number | string) => {
  const shift = String(value ?? '')
  return SHIFT_LABELS[shift] ?? (shift || '-')
}
