import type {
  StabilityColItem,
  StabilityRecordGroup,
} from '@/types/rd/stability'

export interface TemplateRow {
  template: string
  period: string
}

export interface CycleConfig {
  template: string
  period: string
  cols: string[]
}

export type TemplateKey = 'yingcai' | 'yinong1' | 'yinong2'

export interface PresetTemplate {
  key: TemplateKey
  label: string
  rows: TemplateRow[]
  items: string[]
  cols: string[]
  cycle: CycleConfig
}

/** 瀛彩指定温度的检测项目写死，不走公共配置 */
export const YINGCAI_FIXED_ITEMS: Record<string, string[]> = {
  光照: ['褪色及变色'],
  高湿: ['外观', '气味'],
}

export const DEFAULT_COL_LABELS = ['1天', '2天', '3天', '1周', '2周', '1月', '2月', '3月']
export const DEFAULT_PERIOD = '3月'
export const DEFAULT_CYCLE: CycleConfig = {
  template: '循环测试:25℃-45℃-25℃- -15℃-25℃ 5day/cycle',
  period: '3个循环(此项数据为每循环数据)',
  cols: ['1cycle', '2cycle', '3cycle'],
}

export const PRESET_TEMPLATES: PresetTemplate[] = [
  {
    key: 'yingcai',
    label: '瀛彩',
    rows: [
      { template: '高湿', period: '1月' },
      { template: '光照', period: '2周' },
      { template: '5℃', period: '3月' },
      { template: '-18℃', period: '1月' },
      { template: '25℃', period: '3月' },
      { template: '40℃', period: '3月' },
      { template: '45℃', period: '3月' },
      { template: '50℃', period: '3月' },
    ],
    items: ['质感', '颜色', '外观', '气味'],
    cols: [...DEFAULT_COL_LABELS],
    cycle: {
      template: '循环测试:25℃-45℃-25℃--15℃-25℃ 5day/cycle',
      period: '3个循环(此项数据为每循环数据)',
      cols: ['1cycle', '2cycle', '3cycle'],
    },
  },
  {
    key: 'yinong1',
    label: '宜侬一',
    rows: [
      { template: '25℃', period: '3月' },
      { template: '-18℃', period: '1月' },
      { template: '5℃', period: '3月' },
      { template: '40℃', period: '3月' },
      { template: '45℃', period: '3月' },
      { template: '50℃', period: '1月' },
      { template: 'D65', period: '2周' },
    ],
    items: ['PH', '粘度/硬度', '颜色', '外观', '气味'],
    cols: [...DEFAULT_COL_LABELS],
    cycle: { ...DEFAULT_CYCLE, cols: [...DEFAULT_CYCLE.cols] },
  },
  {
    key: 'yinong2',
    label: '宜侬二',
    rows: [
      { template: '25℃', period: '5月' },
      { template: '-18℃', period: '5月' },
      { template: '4℃', period: '5月' },
      { template: '40℃', period: '5月' },
      { template: '45℃', period: '5月' },
      { template: '50℃', period: '5月' },
      { template: '常温(日常光)', period: '5月' },
    ],
    items: ['显微镜结构', 'PH', '粘度/硬度', '颜色', '外观', '气味'],
    cols: ['1天', '2天', '3天', '1周', '2周', '1月', '2月', '3月', '4月', '5月'],
    cycle: { ...DEFAULT_CYCLE, cols: [...DEFAULT_CYCLE.cols] },
  },
]

/** 工厂：0 宜侬 / 1 瀛彩；瀛彩默认带瀛彩模板 */
export const resolveDefaultTemplateKey = (customerName?: number | string | null): TemplateKey =>
  Number(customerName) === 1 ? 'yingcai' : 'yinong1'

export const resolveRowItems = (templateName: string, defaultItems: string[]): string[] => {
  const name = String(templateName || '').replace(/\s+/g, '')
  const fixed = YINGCAI_FIXED_ITEMS[name]
  return (fixed && fixed.length) ? [...fixed] : defaultItems
}

export const buildItemCells = (labels: string[], colLabels: string[]) =>
  labels.map(label => ({
    label,
    array: colLabels.map(() => ({ value: null, unit: null })),
  }))

export const buildStabilityTables = (
  key: TemplateKey,
  rowTemplate?: TemplateRow[],
  testItems?: string[],
  colLabels?: string[],
  cycleConfig?: CycleConfig,
) => {
  const preset = PRESET_TEMPLATES.find(item => item.key === key) || PRESET_TEMPLATES[0]
  const rows = (rowTemplate && rowTemplate.length)
    ? rowTemplate
    : preset.rows.map(r => ({ ...r }))
  const items = (testItems && testItems.length) ? testItems : [...preset.items]
  const cols = (colLabels && colLabels.length) ? colLabels : [...preset.cols]
  const cycle = cycleConfig || preset.cycle
  const cycleCols = (cycle.cols && cycle.cols.length) ? cycle.cols : [...DEFAULT_CYCLE.cols]

  const recordArray: StabilityRecordGroup[] = rows.map(row => ({
    template: row.template,
    period: row.period || DEFAULT_PERIOD,
    array: buildItemCells(resolveRowItems(row.template, items), cols),
  }))
  const colArray: StabilityColItem[] = cols.map(label => ({ label }))
  const cycleColArray: StabilityColItem[] = cycleCols.map(label => ({ label }))
  const cycleRecordArray: StabilityRecordGroup[] = [{
    template: cycle.template || DEFAULT_CYCLE.template,
    period: cycle.period || DEFAULT_CYCLE.period,
    array: buildItemCells(items, cycleCols),
  }]

  return { recordArray, colArray, cycleRecordArray, cycleColArray }
}
