/** 人员名单行 */
export interface MesDayLineUserPerson {
  type?: string
  userCode?: string | null
  nickName?: string | null
}

/**
 * userJson 分组项
 * 持久化结构：[{ label, section, array }]
 */
export interface MesDayLineUserGroup {
  /** 组名，如 1组、2组 */
  label: string
  /** 工段编码，如 BZ / GZ */
  section: string
  /** 该组人员 */
  array: MesDayLineUserPerson[]
}

/** userJson 解析后的结构 */
export type MesDayLineUserJson = MesDayLineUserGroup[]

const DEFAULT_GROUP_LABEL = '1组'

export function createEmptyDayLineUserGroup(label = DEFAULT_GROUP_LABEL): MesDayLineUserGroup {
  return {
    label,
    section: '',
    array: [],
  }
}

/** 规范化人员行 */
function normalizePerson(item: Partial<MesDayLineUserPerson> | null | undefined): MesDayLineUserPerson {
  return {
    type: item?.type,
    userCode: item?.userCode ?? null,
    nickName: item?.nickName ?? null,
  }
}

/** 解析 userJson 为分组数组（不兼容旧格式） */
export function parseMesDayLineUserJson(raw?: string | MesDayLineUserJson | null): MesDayLineUserGroup[] {
  const empty = [createEmptyDayLineUserGroup()]
  if (!raw)
    return empty
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!Array.isArray(parsed) || !parsed.length)
      return empty
    return parsed.map((item, idx) => {
      const label = String(item?.label ?? `${idx + 1}组`).trim() || `${idx + 1}组`
      return {
        label,
        section: String(item?.section ?? '').trim(),
        array: Array.isArray(item?.array)
          ? item.array.map((p: Partial<MesDayLineUserPerson>) => normalizePerson(p))
          : [],
      }
    })
  }
  catch {
    return empty
  }
}

/** 序列化为提交用 JSON 字符串 */
export function stringifyMesDayLineUserJson(groups: MesDayLineUserGroup[]): string {
  return JSON.stringify(
    (groups || []).map(g => ({
      label: String(g.label || '').trim(),
      section: String(g.section || '').trim(),
      array: Array.isArray(g.array) ? g.array.map(p => normalizePerson(p)) : [],
    })),
  )
}

/** 每日产线人员名单 t_mes_day_line_user */
export interface MesDayLineUser {
  id?: number
  /** 线长工号 */
  userCode?: string
  /** JSON 字符串，结构为 MesDayLineUserGroup[] */
  userJson?: string
  workDate?: string
  /** 班次：0白班 1晚班 */
  sailings?: string
  delFlag?: number
  remark?: string
  createBy?: string
  createTime?: string
  updateBy?: string
  updateTime?: string
}
