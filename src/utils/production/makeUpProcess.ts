import dayjs from 'dayjs'
import type { MakeUpBalanceInfo } from '@/types/mes/makeUp'
import { add, subtract, toRound } from '@/utils/number'
import type {
  EsiItemLog,
  MakeEquipmentArgOption,
  MakeUpClItem,
  MakeUpItemT0,
  MakeUpProcessItem,
  MakeUpProcessParam,
  MakeUpProcessTimeItem,
} from '@/types/sop/sopMakeUpItem'

export const FILTER_REQUIREMENT_OPTIONS = ['100目', '200目', '300目', '400目', '500目', '600目', '1000目','/']

export function parseJsonArray<T>(raw?: string | null): T[] {
  if (!raw)
    return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as T[] : []
  }
  catch {
    return []
  }
}

export function formatDateTime(value?: string | null) {
  if (!value)
    return ''
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : String(value)
}

export function diffMinutes(endTime?: string | null, startTime?: string | null) {
  if (!endTime || !startTime)
    return 0
  const end = dayjs(endTime)
  const start = dayjs(startTime)
  if (!end.isValid() || !start.isValid())
    return 0
  return end.diff(start, 'second') / 60
}

function emptyTimeItem(): MakeUpProcessTimeItem {
  return {
    startTime: null,
    endTime: null,
    duration: 0,
  }
}

export function normalizeProcessArray(processArray: MakeUpProcessItem[]) {
  for (const item of processArray) {
    if (item.waterNums === undefined)
      item.waterNums = 0
    if (!Array.isArray(item.materialArray))
      item.materialArray = []
    if (!Array.isArray(item.equipmentArgs))
      item.equipmentArgs = []
    for (const equipment of item.equipmentArgs) {
      if (!Array.isArray(equipment.array))
        equipment.array = []
      for (const param of equipment.array) {
        if (!Array.isArray(param.array) || !param.array.length)
          param.array = [emptyTimeItem()]
        if (param.actualRangeMin === undefined)
          param.actualRangeMin = null
        if (param.actualRangeMax === undefined)
          param.actualRangeMax = null
        if (param.actualRange === undefined)
          param.actualRange = ''
        if (param.nums === undefined || param.nums === null)
          param.nums = 0
        for (const sub of param.array) {
          if (sub.duration == null)
            sub.duration = diffMinutes(sub.endTime, sub.startTime)
        }
        computeDuration(param)
      }
    }
  }
  return processArray
}

export function applyPhaseTimeRange(
  processArray: MakeUpProcessItem[],
  startTime?: string,
  endTime?: string,
) {
  for (const item of processArray) {
    if (!item.startTime && startTime)
      item.startTime = startTime
    if (!item.endTime && endTime)
      item.endTime = endTime
  }
}

/** 按上料记录最早时间定位各主分项开始，并补齐相邻分项区间（对齐后台配制工艺） */
export function applyPhaseStartFromMaterialUp(
  processArray: MakeUpProcessItem[],
  upList: Array<{ materialName?: string, recorddate?: string }>,
  batchStartTime?: string,
  batchEndTime?: string,
) {
  for (const item of processArray) {
    const materialCodes = (item.materialArray || [])
      .map(m => m.materialCode)
      .filter((code): code is string => !!code)
    if (!materialCodes.length)
      continue
    const dates = upList
      .filter(row => row.materialName && materialCodes.includes(row.materialName) && row.recorddate)
      .map(row => String(row.recorddate))
    if (!dates.length)
      continue
    const earliest = dates.reduce((pre, current) =>
      dayjs(current).isBefore(dayjs(pre)) ? current : pre)
    item.startTime = formatDateTime(earliest)
  }

  for (let pi = 0; pi < processArray.length; pi++) {
    const item = processArray[pi]
    if (!item.startTime) {
      let start = batchStartTime
      if (pi > 0) {
        const preTimes = processArray.slice(0, pi).filter(i => i.startTime).map(i => i.startTime!)
        if (preTimes.length)
          start = preTimes[preTimes.length - 1]
      }
      if (start)
        item.startTime = start
    }
    if (!item.endTime) {
      let end = batchEndTime
      if (pi < processArray.length - 1) {
        const afterTimes = processArray.slice(pi + 1).filter(i => i.startTime).map(i => i.startTime!)
        if (afterTimes.length)
          end = afterTimes[0]
      }
      if (end)
        item.endTime = end
    }
  }
}

/** 主分项竖线标注（markLine），对齐后台 mes/makeUp 曲线 */
export function buildPhaseMarkLineSeries(processArray: MakeUpProcessItem[]) {
  const series: Array<Record<string, unknown>> = []
  for (const item of processArray) {
    if (!item.category || !item.startTime)
      continue
    const ts = dayjs(item.startTime)
    if (!ts.isValid())
      continue
    const label = `${item.category}分项`
    series.push({
      name: label,
      type: 'line',
      data: [],
      markLine: {
        silent: true,
        symbol: ['circle', 'arrow'],
        label: {
          show: true,
          position: 'insideEndTop',
          formatter: label,
        },
        lineStyle: {
          type: 'dashed',
        },
        data: [{ xAxis: ts.valueOf() }],
      },
    })
  }
  return series
}

export function clearProcessActuals(processArray: MakeUpProcessItem[]) {
  for (const item of processArray) {
    for (const equipment of item.equipmentArgs || []) {
      for (const param of equipment.array || []) {
        param.nums = 0
        param.duration = 0
        param.actualRange = ''
        param.actualRangeMin = null
        param.actualRangeMax = null
        param.array = [emptyTimeItem()]
      }
    }
  }
}

export function computeDuration(param: MakeUpProcessParam) {
  let minutes = add(0, 0)
  for (const item of param.array || []) {
    if (item.duration && Number(item.duration) > 0)
      minutes = add(minutes, item.duration)
  }
  param.duration = minutes.toNumber()
}

export function formatActualRange(param: MakeUpProcessParam) {
  if (param.actualRange)
    return param.actualRange
  const hasMin = param.actualRangeMin != null
  const hasMax = param.actualRangeMax != null
  if (hasMin && hasMax)
    return `${param.actualRangeMin}-${param.actualRangeMax}`
  return ''
}

export function isDurationInRange(param: MakeUpProcessParam) {
  if (param.standTime === null || param.standTime === undefined || param.standTime === '')
    return true
  if (param.duration === null || param.duration === undefined || param.duration === '')
    return true
  let lower = Number(param.standTime)
  let higher = Number(param.standTime)
  if (param.diffTime) {
    lower = subtract(lower, param.diffTime).toNumber()
    higher = add(higher, param.diffTime).toNumber()
  }
  const duration = Number(param.duration)
  return duration >= lower && duration <= higher
}

export function formatDuration(value: unknown, digits = 2) {
  const rounded = toRound(value, digits)
  return rounded == null ? '' : rounded.toFixed(digits)
}

const UNIT_OPTIONS = [
  { label: '温度', unit: '℃' },
  { label: '真空', unit: 'mPa' },
  { label: '搅拌', unit: 'rpm' },
  { label: '均质', unit: 'rpm' },
  { label: '快桨', unit: 'rpm' },
]

export function paramUnit(label?: string) {
  return UNIT_OPTIONS.find(item => item.label === label)?.unit || ''
}

function getClosestToStandard(array: number[], standVal: number | string | null | undefined) {
  if (!array.length)
    return 0
  if (standVal === null || standVal === undefined)
    return array[0]
  const target = Number(standVal)
  let closest = array[0]
  let minDiff = Math.abs(array[0] - target)
  for (let i = 1; i < array.length; i++) {
    const diff = Math.abs(array[i] - target)
    if (diff < minDiff) {
      minDiff = diff
      closest = array[i]
    }
  }
  return closest
}

function mergeTimeArrayGapsLessThanOneMinute(intervals: MakeUpProcessTimeItem[]) {
  if (!intervals.length)
    return []
  const oneMinMs = 60 * 1000
  const sorted = [...intervals].sort((a, b) => dayjs(a.startTime || 0).valueOf() - dayjs(b.startTime || 0).valueOf())
  const out: MakeUpProcessTimeItem[] = []
  for (const seg of sorted) {
    if (!out.length) {
      out.push({ ...seg })
      continue
    }
    const prev = out[out.length - 1]
    const gapMs = dayjs(seg.startTime || 0).valueOf() - dayjs(prev.endTime || 0).valueOf()
    if (!Number.isNaN(gapMs) && gapMs < oneMinMs) {
      prev.endTime = seg.endTime
      prev.duration = diffMinutes(prev.endTime, prev.startTime)
    }
    else {
      out.push({ ...seg })
    }
  }
  return out
}

function buildTimeArray(
  arr: EsiItemLog[],
  value: number | undefined,
  diff: number | string | null | undefined,
  matchAnyNumeric = false,
) {
  const tempArray = [...arr].sort((a, b) => dayjs(a.eventTime).valueOf() - dayjs(b.eventTime).valueOf())
  if (!tempArray.length)
    return []

  const breakIntervalMs = 60 * 1000
  const array: MakeUpProcessTimeItem[] = []
  let startTime: string | undefined
  let prevEventTime: string | undefined
  let prevTimestamp: number | undefined
  for (const item of tempArray) {
    const currentTimestamp = dayjs(item.eventTime).valueOf()
    if (startTime && prevTimestamp && !Number.isNaN(currentTimestamp) && currentTimestamp - prevTimestamp >= breakIntervalMs) {
      array.push({
        startTime,
        endTime: prevEventTime,
        duration: diffMinutes(prevEventTime, startTime),
      })
      startTime = undefined
    }

    const hasValue = value !== undefined && value !== null
    const hasDiff = diff !== undefined && diff !== null && diff !== ''
    let isMatch = false
    if (matchAnyNumeric) {
      const n = Number(item.actualValue)
      isMatch = item.actualValue !== null && item.actualValue !== undefined && item.actualValue !== '' && !Number.isNaN(n)
    }
    else {
      isMatch = !(hasValue && hasDiff) || Math.abs(Number(value) - Number(item.actualValue)) <= Number(diff)
    }
    if (!isMatch) {
      if (startTime) {
        array.push({
          startTime,
          endTime: formatDateTime(item.eventTime),
          duration: diffMinutes(item.eventTime, startTime),
        })
        startTime = undefined
      }
    }
    else if (!startTime) {
      startTime = formatDateTime(item.eventTime)
    }
    prevEventTime = formatDateTime(item.eventTime)
    prevTimestamp = currentTimestamp
  }
  if (startTime) {
    const t = prevEventTime || formatDateTime(tempArray[tempArray.length - 1].eventTime)
    array.push({
      startTime,
      endTime: t,
      duration: diffMinutes(t, startTime),
    })
  }
  return mergeTimeArrayGapsLessThanOneMinute(array)
}

function applyActualRange(
  item: MakeUpProcessItem,
  param: MakeUpProcessParam,
  argsArray: MakeEquipmentArgOption[],
  logs: EsiItemLog[],
) {
  param.actualRangeMin = null
  param.actualRangeMax = null
  param.actualRange = ''
  if (!item.startTime || !item.endTime)
    return
  const dataItemNo = argsArray.find(arg => arg.label === param.label)?.value
  if (!dataItemNo)
    return
  const values = logs
    .filter(log => log.dataItemNo === dataItemNo && inPhase(log, item))
    .map(log => Number(log.actualValue))
    .filter(n => !Number.isNaN(n))
  if (!values.length)
    return
  const min = Math.min(...values)
  const max = Math.max(...values)
  param.actualRangeMin = min
  param.actualRangeMax = max
  param.actualRange = `${min}-${max}`
}

function inPhase(log: EsiItemLog, item: MakeUpProcessItem) {
  if (!log.eventTime || !item.startTime || !item.endTime)
    return false
  const event = formatDateTime(log.eventTime)
  return event > item.startTime && event < item.endTime
}

export function bringInEsiLogs(options: {
  processArray: MakeUpProcessItem[]
  equipmentNo: string
  argsArray: MakeEquipmentArgOption[]
  logs: EsiItemLog[]
}) {
  const { processArray, equipmentNo, argsArray, logs } = options
  for (const item of processArray) {
    for (const equipment of item.equipmentArgs || []) {
      if (equipment.equipmentNo !== equipmentNo)
        continue
      for (const param of equipment.array || []) {
        const arg = argsArray.find(o => o.label === param.label)
        const dataItemNo = arg?.value
        const diffVal = arg?.diffVal
        if (!dataItemNo) {
          computeDuration(param)
          continue
        }
        const itemLogs = logs.filter(log => log.dataItemNo === dataItemNo)
        if (!itemLogs.length || !item.endTime || !item.startTime) {
          computeDuration(param)
          continue
        }
        const hasStand = param.standVal !== null && param.standVal !== undefined && param.standVal !== ''
        let array: EsiItemLog[] = []
        let value: number | undefined
        let matchAnyNumeric = false
        if (hasStand) {
          let lower = Number(param.standVal)
          let higher = Number(param.standVal)
          if (param.diffVal) {
            lower = subtract(lower, param.diffVal).toNumber()
            higher = add(higher, param.diffVal).toNumber()
          }
          array = itemLogs.filter((log) => {
            const n = Number(log.actualValue)
            return inPhase(log, item) && !Number.isNaN(n) && n >= lower && n <= higher
          })
          value = getClosestToStandard(array.map(log => Number(log.actualValue)), param.standVal)
          param.nums = value
        }
        else {
          array = itemLogs.filter((log) => {
            if (!inPhase(log, item))
              return false
            const n = Number(log.actualValue)
            return log.actualValue !== null && log.actualValue !== undefined && log.actualValue !== '' && !Number.isNaN(n)
          })
          if (array.length) {
            const numsList = array.map(log => Number(log.actualValue)).filter(n => !Number.isNaN(n))
            value = numsList.reduce((a, b) => a + b, 0) / numsList.length
            param.nums = value
            matchAnyNumeric = true
          }
          else {
            param.array = []
            computeDuration(param)
            continue
          }
        }
        param.array = array.length ? buildTimeArray(array, value, diffVal, matchAnyNumeric) : []
        computeDuration(param)
        applyActualRange(item, param, argsArray, logs)
      }
    }
  }
}

function getMostFrequent(array: Array<string | number | null | undefined>) {
  const frequency: Record<string, number> = {}
  let maxCount = 0
  let mostFrequent: Array<string | number> = []

  for (const num of array) {
    if (num === null || num === undefined)
      continue
    const key = String(num)
    frequency[key] = (frequency[key] || 0) + 1
    if (frequency[key] > maxCount) {
      maxCount = frequency[key]
      mostFrequent = [num]
    }
    else if (frequency[key] === maxCount) {
      mostFrequent.push(num)
    }
  }

  return {
    values: mostFrequent,
    count: maxCount,
  }
}

export function buildParamChartOptions(options: {
  logs: EsiItemLog[]
  argsArray: MakeEquipmentArgOption[]
  startTime?: string
  endTime?: string
  processArray?: MakeUpProcessItem[]
}) {
  const { logs, argsArray, startTime, endTime, processArray } = options
  if (!logs.length || !argsArray.length)
    return []

  const itemSet = new Set<string>()
  for (const log of logs) {
    if (log.dataItemNo)
      itemSet.add(log.dataItemNo)
  }

  const markLineSeries = buildPhaseMarkLineSeries(processArray || [])

  const chartOptions: Array<Record<string, unknown>> = []
  for (const itemNo of itemSet) {
    const array = logs.filter(i => itemNo === i.dataItemNo)
    const frequent = getMostFrequent(array.map(i => i.actualValue))
    const value = frequent.values[0]
    if (value === undefined)
      continue
    const arr = array.filter(i => i.actualValue === value)
    if (!arr.length)
      continue
    const arg = argsArray.find(i => i.value === itemNo)
    if (!arg?.label)
      continue

    const dataArray = array
      .filter(i => i.eventTime != null)
      .map(i => [dayjs(i.eventTime).valueOf(), i.actualValue] as [number, string | number | null | undefined])

    chartOptions.push({
      title: {
        text: arg.label,
        left: 'center',
        textStyle: { fontSize: 14, fontWeight: 'normal' },
      },
      tooltip: {
        trigger: 'axis',
      },
      grid: {
        left: 48,
        right: 16,
        top: markLineSeries.length ? 48 : 36,
        bottom: 48,
      },
      xAxis: {
        type: 'time',
        boundaryGap: false,
        min: startTime || undefined,
        max: endTime || undefined,
      },
      yAxis: {
        type: 'value',
        scale: true,
      },
      dataZoom: [
        { type: 'inside', start: 0, end: 100 },
        { start: 0, end: 100, height: 16, bottom: 6 },
      ],
      series: [
        {
          name: arg.label,
          type: 'line',
          smooth: true,
          symbol: 'none',
          areaStyle: {},
          data: dataArray,
        },
        ...markLineSeries,
      ],
    })
  }
  return chartOptions
}

export function normalizeClArray(raw?: string | null): MakeUpClItem[] {
  const list = parseJsonArray<MakeUpClItem>(raw)
  for (const item of list) {
    if (item.label === '过滤要求' && !item.type) {
      item.type = 'select'
      item.options = [...FILTER_REQUIREMENT_OPTIONS]
    }
  }
  return list
}

export function normalizeItemArrayT0(raw?: string | null, resetActual = false): MakeUpItemT0[] {
  const list = parseJsonArray<MakeUpItemT0>(raw)
  if (resetActual) {
    for (const item of list)
      item.actualVal = null
  }
  return list
}

export function computeMakeUpActualNums(processArray: MakeUpProcessItem[]) {
  let actualNums = add(0, 0)
  let waterNums = add(0, 0)
  for (const item of processArray) {
    for (const material of item.materialArray || []) {
      if (material.nums)
        actualNums = add(actualNums, material.nums)
    }
    if (item.waterNums) {
      waterNums = add(waterNums, item.waterNums)
      actualNums = add(actualNums, item.waterNums)
    }
  }
  return {
    actualNums: actualNums.toNumber(),
    waterNums: waterNums.toNumber(),
  }
}

export function emptyBalanceInfo(): MakeUpBalanceInfo {
  return {
    outNums: null,
    qyNums: null,
    loss: null,
    actualOutput: null,
    wlRate: null,
    wlRateStandard: '',
  }
}

