import dayjs from 'dayjs'
import { useAuthStore } from '@/store/authStore'
import http from '@/utils/request'

interface Dict {
  dictValue: string
  dictLabel: string
  [key: string]: unknown
}

type DictStorageMap = Record<string, Dict[]>

const STATUS_FALLBACK: Dict[] = [
  { dictValue: '0', dictLabel: '待提交' },
  { dictValue: '1', dictLabel: '待审核' },
  { dictValue: '2', dictLabel: '已通过' },
  { dictValue: '3', dictLabel: '已驳回' },
]

function readDictStorage(): DictStorageMap {
  const data = uni.getStorageSync('dict_data')
  if (data && typeof data === 'object')
    return data as DictStorageMap
  return {}
}

function writeDictStorage(dictData: DictStorageMap) {
  uni.setStorageSync('dict_data', dictData)
}

/** 登录时拉取全部字典并写入本地缓存 */
export async function ensureDictData(force = false) {
  const cached = readDictStorage()
  if (!force && Object.keys(cached).length > 0)
    return cached

  const dictRes = await http.get<DictStorageMap>('/system/dict/all', undefined, { skipLoading: true })
  const next = (dictRes && typeof dictRes === 'object') ? dictRes : {}
  writeDictStorage(next)
  return next
}

export function clearDictData() {
  uni.removeStorageSync('dict_data')
}

export const filterParams = (obj: any) => {
  const _newPar: any = {}
  for (const key in obj) {
    // 如果对象属性的值不为空，就保留该属性；这里做了限制：属性值为 0 或 false 也保留，且全部为空格的字符串视为无效。
    if (
      (obj[key] === 0 || obj[key] === false || obj[key])
      && obj[key].toString().replace(/(^\s*)|(\s*$)/g, '') !== ''
      && key !== 'page'
      && key !== 'limit'
    ) {
      _newPar[key] = obj[key]
    }
  }
  return _newPar
}

export const navTo = (url: string) => {
  uni.navigateTo({
    url,
  })
}

export const previewImg = (url?: string) => {
  if (url) {
    uni.previewImage({
      urls: [url],
    })
  }
}

export const getDictOptions = (dictType: string) => {
  const dictData = readDictStorage()
  const options = dictData[dictType]
  if (Array.isArray(options) && options.length)
    return options
  // 审核状态兜底，避免字典未加载时筛选项为空
  if (dictType === 'process_status')
    return STATUS_FALLBACK
  return []
}

export const getDictData = (dictType: string) => {
  const array = getDictOptions(dictType)
  if (array && array[0]) {
    return array.map((i: Dict) => {
      return {
        value: i.dictValue,
        text: i.dictLabel,
      }
    })
  }
}

export const getDictLabel = (dictType: string, dictValue: string) => {
  if (dictValue) {
    const dictData = uni.getStorageSync('dict_data')
    const array = dictData[dictType].filter(
      (i: Dict) => i.dictValue === dictValue,
    )
    if (Array.isArray(array) && array[0]) {
      return array[0].dictLabel
    }
  }
}

export const getDictLabels = (dictType: string, dictValue: string) => {
  if (dictValue) {
    const vals = dictValue.split(',')
    if (vals.length > 0) {
      const labelArray = []
      for (const v of vals) {
        labelArray.push(getDictLabel(dictType, v))
      }
      if (labelArray.length > 0) {
        return labelArray.join(',')
      }
    }
  }
}

export const getOptionsLabel = (array: Array<any>, value: string) => {
  const arr = array.filter(i => i.value === value)
  if (arr && arr[0]) {
    return arr[0].label
  }
  else {
    return ''
  }
}

/** wd-datetime-picker 返回毫秒时间戳，提交接口前需格式化为 yyyy-MM-dd */
export const formatDateParam = (value: string | number | undefined | null) => {
  if (value === undefined || value === null || value === '')
    return ''
  if (typeof value === 'number')
    return dayjs(value).format('YYYY-MM-DD')
  const str = String(value).trim()
  if (/^\d+$/.test(str)) {
    const num = Number(str)
    const ms = str.length <= 10 ? num * 1000 : num
    return dayjs(ms).format('YYYY-MM-DD')
  }
  return str.slice(0, 10)
}

/**
 * 按当前时间推断报工日期/班次：
 * 08:30 ~ 20:30 白班；20:30 ~ 次日 08:30 晚班（凌晨跨日归属前一天）
 */
export const inferWorkShiftFromNow = (): { workDate: string, sailings: '0' | '1' } => {
  const now = new Date()
  const minutes = now.getHours() * 60 + now.getMinutes()
  const dayShiftStart = 8 * 60 + 30
  const nightShiftStart = 20 * 60 + 30
  const formatDateOnly = (date: Date) => dayjs(date).format('YYYY-MM-DD')

  if (minutes >= nightShiftStart)
    return { workDate: formatDateOnly(now), sailings: '1' }
  if (minutes < dayShiftStart) {
    const prev = new Date(now)
    prev.setDate(prev.getDate() - 1)
    return { workDate: formatDateOnly(prev), sailings: '1' }
  }
  return { workDate: formatDateOnly(now), sailings: '0' }
}

/** 表单日期值转为 wd-datetime-picker 所需的时间戳 */
export const toDatePickerValue = (value: string | number | undefined | null): string | number => {
  if (value === undefined || value === null || value === '')
    return ''
  if (typeof value === 'number')
    return value
  const str = String(value).trim()
  if (/^\d+$/.test(str)) {
    const num = Number(str)
    return str.length <= 10 ? num * 1000 : num
  }
  const parsed = dayjs(str.slice(0, 10))
  return parsed.isValid() ? parsed.valueOf() : ''
}

export const getOptionsLabels = (array: Array<any>, value: string) => {
  if (value) {
    const vals = value.split(',')
    if (vals.length > 0) {
      const labelArray = []
      for (const v of vals) {
        labelArray.push(getOptionsLabel(array, v))
      }
      if (labelArray.length > 0) {
        return labelArray.join(',')
      }
    }
  }
  const arr = array.filter(i => i.value === value)
  if (arr && arr[0]) {
    return arr[0].label
  }
}

export const resetForm = (obj: any) => {
  const keys = Object.keys(obj)
  for (const key of keys) {
    obj[key] = undefined
  }
}

/**
 * 将总秒数转换成 分：秒
 * @param seconds - 秒
 */
export const secondToMinute = (seconds: number) => {
  const SECONDS_A_MINUTE = 60
  const minuteNum = Math.floor(seconds / SECONDS_A_MINUTE)
  const second = seconds - minuteNum * SECONDS_A_MINUTE
  return `${minuteNum}分${second}秒`
}

/**
 * 根据日期计算年龄
 */
export const getAge = (val: any) => {
  const currentYear = new Date().getFullYear()
  const calculationYear = new Date(val).getFullYear()
  const wholeTime = currentYear + val.substring(4)
  const calculationAge = currentYear - calculationYear

  // 判断是否过了生日
  if (new Date().getTime() > new Date(wholeTime).getTime()) {
    return calculationAge
  }
  else {
    return calculationAge - 1
  }
}

export const hasPerms = (perms: string) => {
  const authStore = useAuthStore()
  const userPerms = authStore.perms || []
  if (userPerms) {
    return userPerms.includes(perms)
  }
  return false
}

export const hasRole = (roles: string) => {
  const authStore = useAuthStore()
  const userRoles = authStore.roles || []
  if (userRoles) {
    return userRoles.includes(roles)
  }
  return false
}
