/** 进站带入工时的分组项（请求体，不落库） */
export interface MesLotOpGroupItem {
  /** 分组名，如「1组」 */
  groupName?: string
  /** 工段，如 BZ */
  section?: string
  /** 该组选中的工号；为空则带入该组全部人员 */
  userCodes?: string[]
  /** 工号 -> 姓名（名单外或开线补人时带入姓名） */
  nickNames?: Record<string, string>
}

/** 生产批操作记录 t_mes_lot_op_log */
export interface MesLotOpLog {
  id?: number
  /** 生产批号（维度） */
  lotNo?: string
  /** 操作类型：enter进站 open开线 pause暂停 resume继续 exit出站 clean清线 close结单 */
  opType?: string
  /** 暂停原因：见 REASON_TYPE_OPTIONS；开线自动备线，出站/清线自动清线 */
  reasonType?: string
  /** 进站带入工时的分组名（仅请求用，不落库；多组时优先用 groups） */
  groupName?: string
  /** 进站带入工时的工段（仅请求用，不落库；多组时优先用 groups） */
  section?: string
  /** 进站/开线多组带入（请求体，不落库） */
  groups?: MesLotOpGroupItem[]
  /** 暂停/继续选中的工号（请求体，不落库） */
  userCodes?: string[]
  /** 继续时补充人员姓名（请求体，不落库）：工号 -> 姓名 */
  extraNickNames?: Record<string, string>
  /** 历史字段，新操作记录不再提交 */
  lotDayId?: number
  /** 历史报工数量，新操作记录不再写入 */
  nums?: number | string
  /** 人员名单（暂停/出站/开线落库，逗号分隔姓名） */
  nickNames?: string
  /** 进站带入名单用的日期（请求体，不落库） */
  workDate?: string
  /** 进站带入名单用的班次（请求体，不落库） */
  sailings?: string
  remark?: string
  delFlag?: number
  createBy?: string
  createTime?: string
  updateBy?: string
  updateTime?: string
}
