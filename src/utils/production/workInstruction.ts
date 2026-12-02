import type {
  WorkInstructionArchive,
  WorkInstructionBomItem,
  WorkInstructionCubicle,
  WorkInstructionDescPart,
  WorkInstructionEquipmentType,
  WorkInstructionEquipmentUsage,
  WorkInstructionLot,
  WorkInstructionView,
  WorkInstructionWorkType,
} from '@/types/project/workInstruction'

/** 预处理工段，产能标准里不展示 */
const PREPROCESS_SECTION_ID = 271
/** BOM 最多展示 5 级，再深的子件不再展开 */
const BOM_MAX_LEVEL = 5

const MB005_LABEL: Record<string, string> = {
  105: '原料',
  104: '包材',
  103: '半成品',
  102: '裸装品',
  101: '成品',
}

const FIXED_STEPS: { step: string, desc: string }[] = [
  { step: '领料', desc: '半成品容器标签内容必须与领料单上内容一致，确认"合格"标识' },
  { step: '确认', desc: '对照标准品，核对半成品的气味、状态、颜色是否合格，料体状态及肤感与签样一致。' },
  { step: '开线确认', desc: '根据《生产准备及生产前后清场管理规程》，对设备、流水线、生产器具进行确认，符合开线条件' },
]

function parseJson<T>(value: unknown, fallback: T): T {
  if (value == null || value === '')
    return fallback
  if (typeof value !== 'string')
    return value as T
  try {
    return JSON.parse(value) as T
  }
  catch {
    return fallback
  }
}

function cellText(value: unknown) {
  if (value == null || value === '')
    return '-'
  return String(value)
}

function mb005Label(value?: string) {
  if (!value)
    return '-'
  return MB005_LABEL[String(value)] || String(value)
}

function sameId(left?: string | number, right?: string | number) {
  if (left == null || right == null || left === '' || right === '')
    return false
  return String(left) === String(right)
}

function bomCode(bomData: WorkInstructionBomItem[], bomId?: string | number) {
  const matched = bomData.find(item => sameId(item.id, bomId))
  return matched?.md003 || (bomId == null ? '' : String(bomId))
}

function sectionText(md003: string | undefined, cubicles: WorkInstructionCubicle[], bomData: WorkInstructionBomItem[]) {
  if (!md003)
    return '-'
  const labels: string[] = []
  for (const cubicle of cubicles) {
    for (const section of cubicle.sectionArray || []) {
      const sectionId = Number(section.id)
      for (const work of section.workTypeArray || []) {
        if (sectionId === 271 && bomCode(bomData, work.bomId) === md003) {
          labels.push(`${section.label || ''}/${work.parentLabel || ''}/${work.label || ''}`)
        }
      }
      if (sectionId === 272 && bomCode(bomData, section.bomId) === md003)
        labels.push(section.label || '')
      if (sectionId === 273 && bomCode(bomData, cubicle.id) === md003)
        labels.push(section.label || '')
    }
  }
  return labels.filter(Boolean).join(',') || '-'
}

function toBomTree(list: WorkInstructionBomItem[], md001?: string, depth = 0): WorkInstructionBomItem[] {
  if (depth >= BOM_MAX_LEVEL)
    return []
  return list.filter((item) => {
    if ((item.md001 || '') !== (md001 || ''))
      return false
    const children = toBomTree(list, item.md003, depth + 1)
    if (children.length)
      item.children = children
    return true
  })
}

function countBomRows(node: WorkInstructionBomItem): number {
  return 1 + (node.children || []).reduce((sum, child) => sum + countBomRows(child), 0)
}

function bomTreeDepth(nodes: WorkInstructionBomItem[], depth = 1): number {
  let maxDepth = depth
  for (const node of nodes) {
    if (node.children?.length)
      maxDepth = Math.max(maxDepth, bomTreeDepth(node.children, depth + 1))
  }
  return nodes.length ? maxDepth : 0
}

function flattenBom(
  nodes: WorkInstructionBomItem[],
  depth: number,
  ancestorLevels: { code: string, name: string }[],
  maxDepth: number,
  cubicles: WorkInstructionCubicle[],
  bomData: WorkInstructionBomItem[],
  rows: WorkInstructionView['bomRows'],
) {
  nodes.forEach((node, index) => {
    const span = countBomRows(node)
    const code = cellText(node.md003)
    const name = cellText(node.mb002)
    const levels = ancestorLevels.map(level => ({
      code: level.code,
      name: level.name,
      span: 0,
    }))
    levels.push({ code, name, span })
    while (levels.length < maxDepth)
      levels.push({ code: '', name: '', span: 1 })
    rows.push({
      key: `${depth}-${node.md003 || index}-${rows.length}`,
      depth,
      levels,
      md017: cellText(node.md017),
      mb003: cellText(node.mb003),
      md006: cellText(node.md006),
      md007: cellText(node.md007),
      mb005: mb005Label(node.mb005),
      md008: cellText(node.md008),
      section: sectionText(node.md003, cubicles, bomData),
    })
    if (node.children?.length) {
      flattenBom(
        node.children,
        depth + 1,
        [...ancestorLevels, { code, name }],
        maxDepth,
        cubicles,
        bomData,
        rows,
      )
    }
  })
}

function bomField(bomData: WorkInstructionBomItem[], bomId: string | number | undefined, field: 'mb002' | 'md003' | 'mb005') {
  const matched = bomData.find(item => sameId(item.id, bomId) || sameId(item.md003, bomId))
  return matched?.[field]
}

function parseImages(imgs: WorkInstructionWorkType['homeworkImgs']) {
  if (!imgs)
    return []
  if (Array.isArray(imgs)) {
    return imgs
      .map((item) => {
        if (typeof item === 'string')
          return item.trim()
        return String(item?.url || '').trim()
      })
      .filter(Boolean)
  }
  return String(imgs).split(',').map(item => item.trim()).filter(Boolean)
}

export function splitHomeworkDesc(text?: string): WorkInstructionDescPart[] {
  const source = String(text || '')
  if (!source)
    return []
  const parts: WorkInstructionDescPart[] = []
  const pattern = /【([^】]+)】/g
  let last = 0
  for (const match of source.matchAll(pattern)) {
    const index = match.index ?? 0
    if (index > last)
      parts.push({ text: source.slice(last, index), highlight: false })
    parts.push({ text: match[1] || '', highlight: true })
    last = index + match[0].length
  }
  if (last < source.length)
    parts.push({ text: source.slice(last), highlight: false })
  return parts
}

function buildEquipments(cubicles: WorkInstructionCubicle[], equipmentTypes: WorkInstructionEquipmentType[]) {
  const rows: WorkInstructionEquipmentUsage[] = []
  for (const cubicle of cubicles) {
    for (const section of cubicle.sectionArray || []) {
      for (const work of section.workTypeArray || []) {
        for (const usage of work.equipmentTypeArray || []) {
          const matched = equipmentTypes.find(item => sameId(item.id, usage.id))
          rows.push({
            id: usage.id,
            dosage: usage.dosage,
            label: matched?.label || '-',
          })
        }
      }
    }
  }
  return rows
}

function buildProductivity(cubicles: WorkInstructionCubicle[], bomData: WorkInstructionBomItem[]) {
  const rows: WorkInstructionView['productivity'] = []
  cubicles.forEach((cubicle, cubicleIndex) => {
    const sections = (cubicle.sectionArray || []).filter(section => Number(section.id) !== PREPROCESS_SECTION_ID)
    const productivityValues = sections.map(section => cellText(section.productivity))
    const sameProductivity = productivityValues.every(value => value === productivityValues[0])
    sections.forEach((section, sectionIndex) => {
      rows.push({
        key: `${cubicle.id || cubicleIndex}-${section.id || sectionIndex}`,
        name: cellText(bomField(bomData, cubicle.id, 'mb002')),
        code: cellText(bomField(bomData, cubicle.id, 'md003')),
        type: mb005Label(bomField(bomData, cubicle.id, 'mb005') as string | undefined),
        section: cellText(section.label),
        nums: cellText(section.nums),
        productivity: cellText(section.productivity),
        identitySpan: sectionIndex === 0 ? sections.length : 0,
        productivitySpan: sameProductivity ? (sectionIndex === 0 ? sections.length : 0) : 1,
      })
    })
  })
  return rows
}

function buildSteps(cubicles: WorkInstructionCubicle[]) {
  const steps: WorkInstructionView['steps'] = FIXED_STEPS.map((item, index) => ({
    key: `fixed-${index}`,
    no: index + 1,
    step: item.step,
    images: [],
    parts: splitHomeworkDesc(item.desc),
  }))
  let no = FIXED_STEPS.length + 1
  for (const cubicle of cubicles) {
    for (const section of cubicle.sectionArray || []) {
      for (const work of section.workTypeArray || []) {
        if (!work.homeworkDesc)
          continue
        steps.push({
          key: `${cubicle.id || 'c'}-${section.id || 's'}-${work.id || no}`,
          no,
          step: [work.parentLabel, work.label].filter(Boolean).join('/'),
          images: parseImages(work.homeworkImgs),
          parts: splitHomeworkDesc(work.homeworkDesc),
        })
        no += 1
      }
    }
  }
  return steps
}

export function buildWorkInstructionView(
  archive: WorkInstructionArchive,
  equipmentTypes: WorkInstructionEquipmentType[],
  lot: WorkInstructionLot,
): WorkInstructionView {
  const bomData = parseJson<WorkInstructionBomItem[]>(archive.bomArray, [])
  const cubicles = parseJson<WorkInstructionCubicle[]>(archive.cubicleArray, [])
  const root = bomData.find(item => !item.md001)
  const bomTree = root ? toBomTree(bomData.map(item => ({ ...item })), root.md001) : []
  const bomRows: WorkInstructionView['bomRows'] = []
  flattenBom(bomTree, 0, [], bomTreeDepth(bomTree), cubicles, bomData, bomRows)

  return {
    sopCode: archive.sopCode || '',
    lot: {
      customerName: lot.customerName || archive.customerName || '',
      productName: lot.productName || archive.productName || '',
      productNo: lot.productNo || archive.erpCode || '',
    },
    contents: parseJson(archive.gzlContentArray, []),
    productivity: buildProductivity(cubicles, bomData),
    bomRows,
    equipments: buildEquipments(cubicles, equipmentTypes),
    steps: buildSteps(cubicles),
    changes: parseJson(archive.changeArray, []),
  }
}
