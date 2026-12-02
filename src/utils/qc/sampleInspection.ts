import type { Options } from '@/types/common/options'
import type { QcSample } from '@/types/qc/sample'
import { getOptionsLabel } from '@/utils/tools'

export interface InspectionArrayItem {
  label: string
  type?: string
  nums?: number | string
  labelNums?: number | string
}

export const mb005Options: Options[] = [
  { label: '生产辅料', value: '109' },
  { label: '预制原料', value: '108' },
  { label: '预制包材', value: '107' },
  { label: '原料', value: '105' },
  { label: '包材', value: '104' },
  { label: '半成品', value: '103' },
  { label: '裸装品', value: '102' },
  { label: '成品', value: '101' },
]

export const factoryOptions: Options[] = [
  { label: '宜侬', value: '0' },
  { label: '瀛彩', value: '1' },
]

export const lyTypeOptions: Options[] = [
  { label: '首件', value: '0' },
  { label: '中件', value: '1' },
  { label: '末件', value: '2' },
  { label: '观察', value: '3' },
]

export const bcpStorageOptions: Options[] = [
  { label: '10~30℃', value: '0' },
  { label: '<20℃', value: '1' },
  { label: '2-8 ℃', value: '2' },
  { label: '相对湿度45%-65%', value: '3' },
  { label: '避免阳光直射', value: '4' },
]

export const bcStorageOptions: Options[] = [
  { label: '10~26℃', value: '0' },
  { label: '常温', value: '1' },
  { label: '相对湿度35-75%', value: '2' },
  { label: '相对湿度45-65%', value: '3' },
  { label: '避免阳光直射', value: '4' },
]

export const cpStorageOptions: Options[] = [
  { label: '<38℃', value: '0' },
  { label: '相对湿度35-75%', value: '1' },
  { label: '避免阳光直射', value: '2' },
]

export const cpDefaultCcTj = '0,1,2'

export function getInspectionColumnLabels(mb005?: string) {
  if (['101', '102'].includes(mb005 || '')) {
    return ['检验', '留样首件', '留样中件', '留样末件', '留样观察', '客户样']
  }
  return ['检验', '留样', '客户样']
}

export function createDefaultInspectionRows(mb005: string): InspectionArrayItem[] {
  if (['101', '102'].includes(mb005)) {
    return [
      { label: '检验', nums: undefined, labelNums: undefined },
      { label: '留样首件', type: '0', nums: undefined, labelNums: undefined },
      { label: '留样中件', type: '1', nums: undefined, labelNums: undefined },
      { label: '留样末件', type: '2', nums: undefined, labelNums: undefined },
      { label: '留样观察', type: '3', nums: undefined, labelNums: undefined },
      { label: '客户样', nums: undefined, labelNums: undefined },
    ]
  }
  return [
    { label: '检验', nums: undefined, labelNums: undefined },
    { label: '留样', nums: undefined, labelNums: undefined },
    { label: '客户样', nums: undefined, labelNums: undefined },
  ]
}

function migrateLegacyInspectionData(rows: InspectionArrayItem[], data: QcSample, mb005: string) {
  const jyRow = rows.find(r => r.label === '检验')
  if (jyRow) {
    jyRow.nums = data.jyNums
    jyRow.labelNums = data.jyLabelNums
  }
  const cRow = rows.find(r => r.label === '客户样')
  if (cRow) {
    cRow.nums = data.cNums
    cRow.labelNums = data.cLabelNums
  }
  if (['101', '102'].includes(mb005) && data.type != null && data.type !== '') {
    const lyRow = rows.find(r => r.type === data.type)
    if (lyRow) {
      lyRow.nums = data.lyNums
      lyRow.labelNums = data.lyLabelNums
    }
  }
  else {
    const lyRow = rows.find(r => r.label === '留样')
    if (lyRow) {
      lyRow.nums = data.lyNums
      lyRow.labelNums = data.lyLabelNums
    }
  }
}

export function buildInspectionRows(mb005: string, data?: QcSample): InspectionArrayItem[] {
  if (data?.inspectionArray) {
    try {
      const parsed = JSON.parse(data.inspectionArray)
      if (Array.isArray(parsed) && parsed.length) {
        return parsed
      }
    }
    catch {
      // fallback below
    }
  }
  const rows = createDefaultInspectionRows(mb005)
  if (data) {
    migrateLegacyInspectionData(rows, data, mb005)
  }
  return rows
}

export function parseInspectionArray(o: QcSample): InspectionArrayItem[] {
  if (o.inspectionArray) {
    try {
      const parsed = JSON.parse(o.inspectionArray)
      if (Array.isArray(parsed)) {
        return parsed
      }
    }
    catch {
      // ignore
    }
  }
  const rows: InspectionArrayItem[] = []
  if (o.jyNums || o.jyLabelNums) {
    rows.push({ label: '检验', nums: o.jyNums, labelNums: o.jyLabelNums })
  }
  if (o.lyNums || o.lyLabelNums) {
    if (['101', '102'].includes(o.mb005 || '') && o.type != null && o.type !== '') {
      const typeLabelMap: Record<string, string> = {
        0: '留样首件',
        1: '留样中件',
        2: '留样末件',
        3: '留样观察',
      }
      rows.push({
        label: typeLabelMap[o.type] || '留样',
        type: o.type,
        nums: o.lyNums,
        labelNums: o.lyLabelNums,
      })
    }
    else {
      rows.push({ label: '留样', type: o.type, nums: o.lyNums, labelNums: o.lyLabelNums })
    }
  }
  if (o.cNums || o.cLabelNums) {
    rows.push({ label: '客户样', nums: o.cNums, labelNums: o.cLabelNums })
  }
  return rows
}

export function getInspectionNums(item: QcSample, label: string) {
  const row = parseInspectionArray(item).find(r => r.label === label)
  return row?.nums ?? ''
}

export function getInspectionLabelNums(item: QcSample, label: string) {
  const row = parseInspectionArray(item).find(r => r.label === label)
  return Number(row?.labelNums) || 0
}

export function sumInspectionNums(samples: QcSample[], label: string) {
  let total = 0
  for (const item of samples) {
    const value = getInspectionNums(item, label)
    if (value !== '' && value != null) {
      total += Number(value) || 0
    }
  }
  return total || ''
}

export function sumInspectionRows(rows: InspectionArrayItem[]) {
  let nums = 0
  let labelNums = 0
  for (const item of rows) {
    if (item.nums) {
      nums += Number(item.nums) || 0
    }
    if (item.labelNums) {
      labelNums += Number(item.labelNums) || 0
    }
  }
  return { nums, labelNums }
}

export function sampleItemUnit(mb005?: string) {
  return ['101', '102', '104', '107', '109'].includes(mb005 || '') ? 'pcs' : 'g'
}

/** 首件/中件/末件勾选文案，选中项打钩 */
export function formatLyTypeCheckboxes(selectedType: string) {
  return ['0', '1', '2']
    .map((type) => {
      const label = getOptionsLabel(lyTypeOptions, type)
      return `${type === selectedType ? '☑' : '□'}${label}`
    })
    .join('  ')
}

export function getRowLyTypeText(row?: InspectionArrayItem) {
  if (!row?.label?.includes('留样')) {
    return ''
  }
  let type = row.type
  if ((type == null || type === '') && row.label !== '留样') {
    const name = row.label.replace('留样', '')
    const matched = lyTypeOptions.find(o => o.label === name)
    type = matched?.value
    if (!type) {
      return name
    }
  }
  if (type === '0' || type === '1' || type === '2') {
    return formatLyTypeCheckboxes(type)
  }
  if (type != null && type !== '') {
    return getOptionsLabel(lyTypeOptions, type)
  }
  return ''
}

export function getPrintLabel(row: InspectionArrayItem) {
  if (row.label === '检验') {
    return '检验样'
  }
  if (row.label === '客户样') {
    return '客户样'
  }
  return '留样'
}

export function preSampleLabel(type?: string) {
  if (['101', '102'].includes(type || '')) {
    return '入库'
  }
  if (type === '103') {
    return ''
  }
  if (['104', '105', '107', '108', '109'].includes(type || '')) {
    return '到货'
  }
  return ''
}
