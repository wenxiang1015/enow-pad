<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { AttendanceLog } from '@/types/hr/attendanceLog'
import type {
  DayLineUserHoursDetail,
  DayLineUserHoursPayload,
  DayLineUserHoursRow,
} from '@/types/production/dayLineUserHours'
import type { EquipmentExceptionRecord } from '@/types/production/equipmentExceptionRecord'
import type { MesDayLineUser } from '@/types/production/mesDayLineUser'
import type { MesUserHours } from '@/types/production/mesUserHours'
import type { ProdLineStatus } from '@/types/production/prodLineStatus'
import { onLoad } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { allAttendanceLog } from '@/api/hr/attendanceLog'
import { getDayLineUserHours, getDayLineUserLineStatus, saveDayLineUserHours } from '@/api/production/dayLineUser'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { divide, multiply } from '@/utils/number'
import { resolvePageQueryId } from '@/utils/pageContext'

definePage({
  name: 'dayLineUserHours',
  style: {
    navigationBarTitleText: '人员工时',
  },
})

const EXCEPTION_OPTIONS: Record<number, string> = {
  1: '上工考勤异常',
  2: '下工考勤异常',
  6: '有效工时异常',
}

const HOURS_RULES = [
  '统计范围：本线长在对应日期、班次内，所有生产批上下工记录合计（与「上下工」页一致）。',
  '有效工时：type=0 分钟合计；无效工时：type=1；休息工时：type=2（如人员就餐暂停）。',
  '总工时 = 有效 + 无效 + 休息。',
  '工资工时默认 = 总工时半点向下取整（如 1.2h→1.0h）；已保存提报则以提报值为准，可手动修改。',
  '考勤 / SAP 列为对比参考，不参与有效、无效、休息合计。',
]

type HoursEditRow = DayLineUserHoursRow & {
  /** 编辑用：小时 */
  wagesHours?: string | number
}

const toast = useGlobalToast()
const loading = ref(false)
const saving = ref(false)
const pageId = ref<number | null>(null)
const dayLineUser = ref<MesDayLineUser>({})
const userHours = ref<HoursEditRow[]>([])

const lineStatusLoading = ref(false)
const lineStatusList = ref<ProdLineStatus[]>([])

const attendancePopupOpen = ref(false)
const attendanceLoading = ref(false)
const attendanceLogList = ref<AttendanceLog[]>([])
const attendanceTitle = ref('考勤打卡')

const prodPopupOpen = ref(false)
const prodHoursList = ref<DayLineUserHoursDetail[]>([])
const prodTitle = ref('上下工明细')

const headerText = computed(() => {
  const date = dayLineUser.value.workDate
    ? dayjs(dayLineUser.value.workDate).format('YYYY-MM-DD')
    : '-'
  const sailings = String(dayLineUser.value.sailings ?? '') === '1' ? '晚班' : '白班'
  const leader = dayLineUser.value.userCode || '-'
  return `${date} · ${sailings} · 线长 ${leader}`
})

const minutesToHoursText = (minutes?: number | string | null) => {
  if (minutes === null || minutes === undefined || minutes === '')
    return '-'
  return divide(minutes, 60).round(2).toFixed(2)
}

const hoursTypeLabel = (type?: string) => {
  const t = String(type ?? '0')
  if (t === '1')
    return '无效'
  if (t === '2')
    return '休息'
  return '有效'
}

const exceptionList = (row: DayLineUserHoursRow) => {
  return (row.exceptionArray || [])
    .map(v => EXCEPTION_OPTIONS[Number(v)] || String(v))
    .filter(Boolean)
}

const formatDateTime = (value?: string) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : value
}

const toEditRows = (rows: DayLineUserHoursRow[]): HoursEditRow[] => {
  return (rows || []).map((u) => {
    const wagesMinutes = u.wagesMinutes
    let wagesHours: string | number = ''
    if (wagesMinutes !== null && wagesMinutes !== undefined && wagesMinutes !== '')
      wagesHours = divide(Number(wagesMinutes), 60).round(2).toNumber()
    return {
      ...u,
      wagesHours,
      remark: u.remark || '',
    }
  })
}

const hasContent = (value?: string | null) => {
  if (value === null || value === undefined)
    return false
  const text = String(value).trim()
  return text !== '' && text !== '[]' && text !== '{}'
}

const flagDone = (value?: number | null) => Number(value) === 1

const displayMetric = (value?: string | number | null) => {
  if (value === null || value === undefined || value === '')
    return '-'
  return String(value)
}

const checkItems = (row: ProdLineStatus) => [
  { key: 'open', label: '开线', done: hasContent(row.openJson) },
  { key: 'first', label: '首件', done: hasContent(row.firstJson) },
  { key: 'clean', label: '清洁消毒', done: hasContent(row.cleanJson) },
  { key: 'sample', label: '标样', done: flagDone(row.referenceMaterial) },
  { key: 'net', label: '净含量', done: flagDone(row.netContentSc) },
  { key: 'batch', label: '料体批号', done: flagDone(row.batchNo) },
  { key: 'code', label: '编码规则', done: flagDone(row.codingRules) },
  { key: 'box', label: '外箱贴', done: flagDone(row.outerBox) },
  { key: 'env', label: '现场环境', done: flagDone(row.environment) },
  { key: 'close', label: '清线', done: hasContent(row.closeJson) },
]

const metricItems = (row: ProdLineStatus) => {
  const reportQty = row.reportedQuantity != null && row.reportedQuantity !== ''
    ? row.reportedQuantity
    : row.nums
  return [
    { label: '规格', value: displayMetric(row.spec) },
    { label: '净含量', value: displayMetric(row.netContent) },
    { label: '批号', value: displayMetric(row.lotCode) },
    { label: '取样数量', value: displayMetric(row.sampleNums) },
    { label: '不良数量', value: displayMetric(row.defectiveNums) },
    { label: '计划人数', value: displayMetric(row.planPeopleNum) },
    { label: '实际人数', value: displayMetric(row.personNums) },
    { label: '标准人数', value: displayMetric(row.standardNums) },
    { label: '标准产能', value: displayMetric(row.standardCapacity) },
    { label: '报工数量', value: displayMetric(reportQty) },
  ]
}

const latestException = (row: ProdLineStatus): EquipmentExceptionRecord => {
  return (row.exceptions && row.exceptions[0]) || {}
}

const personToneClass = (user: MesUserHours) => {
  if (user?.sex === '0')
    return 'person--male'
  if (user?.sex === '1')
    return 'person--female'
  return 'person--unknown'
}

const loadLineStatus = async (id: number) => {
  lineStatusLoading.value = true
  try {
    const res = await getDayLineUserLineStatus(id) as ApiResult<ProdLineStatus[]>
    if (res.code !== 200) {
      lineStatusList.value = []
      return
    }
    lineStatusList.value = res.data || []
  }
  catch {
    lineStatusList.value = []
  }
  finally {
    lineStatusLoading.value = false
  }
}

const loadHours = async (id: number) => {
  loading.value = true
  try {
    const res = await getDayLineUserHours(id) as ApiResult<DayLineUserHoursPayload>
    if (res.code !== 200 || !res.data) {
      toast.error(res.msg || '加载工时失败')
      return
    }
    dayLineUser.value = res.data.dayLineUser || {}
    userHours.value = toEditRows(res.data.userHours || [])
    void loadLineStatus(id)
  }
  finally {
    loading.value = false
  }
}

const saveWages = async () => {
  if (!pageId.value) {
    toast.error('缺少名单编号')
    return
  }
  if (!userHours.value.length) {
    toast.error('暂无可提报人员')
    return
  }
  const payload = userHours.value.map((u) => {
    const hoursVal = u.wagesHours
    let wagesMinutes: number | null = null
    if (hoursVal !== null && hoursVal !== undefined && hoursVal !== '') {
      const n = Number(hoursVal)
      if (!Number.isNaN(n))
        wagesMinutes = multiply(n, 60).round(2).toNumber()
    }
    return {
      userCode: u.userCode,
      nickName: u.nickName,
      wagesMinutes,
      remark: u.remark,
    }
  })
  saving.value = true
  try {
    const res = await saveDayLineUserHours(pageId.value, payload) as ApiResult<unknown>
    if (res.code !== 200) {
      toast.error(res.msg || '保存失败')
      return
    }
    toast.success('工资工时提报已保存')
    await loadHours(pageId.value)
  }
  catch {
    toast.error('保存失败')
  }
  finally {
    saving.value = false
  }
}

const openAttendanceLog = async (row: DayLineUserHoursRow) => {
  if (!row.userId) {
    toast.error('该员工无用户编号，无法查询考勤')
    return
  }
  const workDate = dayLineUser.value.workDate
  if (!workDate) {
    toast.error('排班日期为空')
    return
  }
  const workDateStr = dayjs(workDate).format('YYYY-MM-DD')
  const searchDateArray = [
    workDateStr,
    dayjs(workDate).add(1, 'day').format('YYYY-MM-DD'),
  ]
  attendanceLoading.value = true
  attendanceTitle.value = `${row.nickName || row.userCode || '员工'} · 考勤打卡`
  try {
    const res = await allAttendanceLog({
      userId: row.userId,
      searchDateArray,
    })
    const list = Array.isArray(res) ? res : ((res as ApiResult<AttendanceLog[]>)?.data || [])
    attendanceLogList.value = (list || []).map((item) => {
      if (!item?.userCheckTime)
        return item
      return {
        ...item,
        userCheckTime: formatDateTime(item.userCheckTime),
      }
    })
    attendancePopupOpen.value = true
  }
  catch {
    toast.error('加载考勤失败')
  }
  finally {
    attendanceLoading.value = false
  }
}

const openProdHours = (row: DayLineUserHoursRow) => {
  prodTitle.value = `${row.nickName || row.userCode || '员工'} · 上下工明细`
  prodHoursList.value = row.hoursArray || []
  prodPopupOpen.value = true
}

onLoad((options) => {
  const id = resolvePageQueryId(options as Record<string, unknown>)
  if (id) {
    pageId.value = id
    void loadHours(id)
  }
  else {
    toast.error('缺少名单编号')
  }
})
</script>

<template>
  <view class="page-wrap">
    <view class="header-card">
      <text class="header-sub">{{ headerText }}</text>
      <view class="header-actions">
        <wd-button
          size="small"
          type="primary"
          :loading="saving"
          :disabled="loading || !userHours.length"
          @click="saveWages"
        >
          保存工资工时提报
        </wd-button>
      </view>
    </view>

    <view class="rules-card">
      <text class="rules-title">计算规则</text>
      <text
        v-for="(rule, idx) in HOURS_RULES"
        :key="idx"
        class="rules-item"
      >
        {{ idx + 1 }}. {{ rule }}
      </text>
    </view>

    <view v-if="loading" class="empty-tip">
      加载中...
    </view>
    <view v-else-if="!userHours.length" class="empty-tip">
      暂无本线长提报的产线工时
    </view>
    <scroll-view v-else scroll-x class="table-scroll">
      <view class="hours-table">
        <view class="thr head">
          <text class="c-idx">序号</text>
          <text class="c-name">员工姓名</text>
          <text class="c-code">工号</text>
          <view class="c-compare">
            <text class="compare-title">工时对比</text>
            <view class="compare-cols">
              <text class="c-type">类型</text>
              <text class="c-time">开始时间</text>
              <text class="c-time">结束时间</text>
              <text class="c-num">时长</text>
              <text class="c-ex">异常状态</text>
            </view>
          </view>
          <text class="c-num">休息工时</text>
          <text class="c-num">有效工时</text>
          <text class="c-num">无效工时</text>
          <text class="c-num">总工时</text>
          <text class="c-remark">备注</text>
          <text class="c-wages">工资工时提报</text>
          <text class="c-ex">异常状态</text>
        </view>

        <view
          v-for="(u, i) in userHours"
          :key="`${u.userCode}_${u.sailings}_${i}`"
          class="trow"
        >
          <text class="c-idx">{{ i + 1 }}</text>
          <text class="c-name">{{ u.nickName || '-' }}</text>
          <text class="c-code">{{ u.userCode || '-' }}</text>
          <view class="c-compare">
            <view class="compare-row">
              <text class="c-type">考勤</text>
              <text class="c-time link" @click="openAttendanceLog(u)">
                {{ u.attendanceStartTime || '-' }}
              </text>
              <text class="c-time link" @click="openAttendanceLog(u)">
                {{ u.attendanceEndTime || '-' }}
              </text>
              <text class="c-num link" @click="openAttendanceLog(u)">
                {{ minutesToHoursText(u.attendanceMinutes) }}
              </text>
              <view class="c-ex danger">
                <text v-for="e in exceptionList(u)" :key="e" class="ex-item">{{ e }}</text>
                <text v-if="!exceptionList(u).length">-</text>
              </view>
            </view>
            <view class="compare-row">
              <text class="c-type">SAP</text>
              <text class="c-time link" @click="openProdHours(u)">
                {{ u.prodMinTime || '-' }}
              </text>
              <text class="c-time link" @click="openProdHours(u)">
                {{ u.prodMaxTime || '-' }}
              </text>
              <text class="c-num link" @click="openProdHours(u)">
                {{ minutesToHoursText(u.prodMinutes) }}
              </text>
              <text class="c-ex" />
            </view>
          </view>
          <text class="c-num">{{ minutesToHoursText(u.restMinutes) }}</text>
          <text class="c-num">{{ minutesToHoursText(u.effectiveMinutes) }}</text>
          <text class="c-num">{{ minutesToHoursText(u.invalidMinutes) }}</text>
          <text class="c-num c-total">{{ minutesToHoursText(u.totalMinutes) }}</text>
          <view class="c-remark">
            <wd-input
              v-model="u.remark"
              size="small"
              placeholder="请输入备注"
              no-border
              clearable
            />
          </view>
          <view class="c-wages">
            <wd-input
              v-model="u.wagesHours"
              type="digit"
              size="small"
              placeholder="小时"
              no-border
              custom-style="text-align:center;"
            />
          </view>
          <view class="c-ex danger">
            <text v-for="e in exceptionList(u)" :key="`r-${e}`" class="ex-item">{{ e }}</text>
            <text v-if="!exceptionList(u).length">-</text>
          </view>
        </view>
      </view>
    </scroll-view>

    <view class="status-section">
      <view class="status-head">
        <text class="status-title">我的产线现况</text>
        <text class="status-meta">
          {{ lineStatusLoading ? '加载中...' : `${lineStatusList.length} 条产线` }}
        </text>
      </view>

      <view v-if="lineStatusLoading" class="status-empty">
        产线现况加载中...
      </view>
      <view v-else-if="!lineStatusList.length" class="status-empty">
        当前日期班次暂无本人开线记录
      </view>
      <view v-else class="status-board">
        <view
          v-for="row in lineStatusList"
          :key="row.id"
          class="line-card"
        >
          <view class="line-head">
            <view class="head-main">
              <text class="lot">{{ row.lotNo || '-' }}</text>
              <text class="name">{{ row.itemName || '-' }}</text>
            </view>
            <view v-if="row.exceptions && row.exceptions.length" class="alarm">
              <view class="lamp" />
              <view class="alarm-text">
                <text class="alarm-reason">{{ latestException(row).abnormalReason || '异常' }}</text>
                <text class="alarm-meta">
                  {{ latestException(row).submitter || '-' }}
                  ·
                  {{ formatDateTime(String(latestException(row).abnormalTime || '')) }}
                </text>
              </view>
            </view>
          </view>

          <view class="line-body">
            <view class="leader">
              <text class="line-no">{{ row.lineNo || '-' }}</text>
              <text class="leader-name">{{ row.createBy || '-' }}</text>
              <text class="leader-time">{{ formatDateTime(row.createTime) }}</text>
            </view>

            <view class="axis">
              <view class="check-row">
                <view
                  v-for="item in checkItems(row)"
                  :key="item.key"
                  class="cell"
                  :class="item.done ? 'done' : 'todo'"
                >
                  {{ item.label }}
                </view>
              </view>
              <view class="people-row">
                <template v-if="row.users && row.users.length">
                  <view
                    v-for="user in row.users"
                    :key="user.userCode"
                    class="person"
                    :class="personToneClass(user)"
                  >
                    <text class="person-name">{{ user.nickName || user.userCode }}</text>
                  </view>
                </template>
                <text v-else class="people-empty">暂无上岗人员</text>
              </view>
            </view>

            <view class="metrics">
              <view
                v-for="item in metricItems(row)"
                :key="item.label"
                class="metric"
              >
                <text class="metric-label">{{ item.label }}</text>
                <text class="metric-value">{{ item.value }}</text>
              </view>
            </view>
          </view>
        </view>
      </view>
    </view>

    <wd-popup v-model="attendancePopupOpen" position="center" closable round custom-style="width: 86%; max-width: 720rpx;">
      <view class="popup-panel">
        <text class="popup-title">{{ attendanceTitle }}</text>
        <view v-if="attendanceLoading" class="popup-empty">
          加载中...
        </view>
        <view v-else-if="!attendanceLogList.length" class="popup-empty">
          近两日暂无打卡记录
        </view>
        <scroll-view v-else scroll-y class="popup-scroll">
          <view class="popup-table">
            <view class="popup-head">
              <text class="p-addr">打卡地址</text>
              <text class="p-time">打卡时间</text>
            </view>
            <view
              v-for="item in attendanceLogList"
              :key="`${item.id}_${item.userCheckTime}`"
              class="popup-row"
            >
              <text class="p-addr">{{ item.userAddress || '-' }}</text>
              <text class="p-time">{{ item.userCheckTime || '-' }}</text>
            </view>
          </view>
        </scroll-view>
      </view>
    </wd-popup>

    <wd-popup v-model="prodPopupOpen" position="center" closable round custom-style="width: 92%; max-width: 960rpx;">
      <view class="popup-panel">
        <text class="popup-title">{{ prodTitle }}</text>
        <view v-if="!prodHoursList.length" class="popup-empty">
          今日暂无上下工记录
        </view>
        <scroll-view v-else scroll-y class="popup-scroll">
          <view class="popup-table">
            <view class="popup-head">
              <text class="p-type">类型</text>
              <text class="p-lot">生产批</text>
              <text class="p-line">产线</text>
              <text class="p-range">上工</text>
              <text class="p-range">下工</text>
              <text class="p-mins">时长</text>
            </view>
            <view
              v-for="item in prodHoursList"
              :key="`${item.id}_${item.startTime}`"
              class="popup-row"
            >
              <text class="p-type" :class="`type-${item.type || '0'}`">{{ hoursTypeLabel(item.type) }}</text>
              <text class="p-lot">{{ item.lotNo || '-' }}</text>
              <text class="p-line">{{ item.lineNo || '-' }}</text>
              <text class="p-range">{{ formatDateTime(item.startTime) }}</text>
              <text class="p-range">{{ formatDateTime(item.endTime) }}</text>
              <text class="p-mins">{{ minutesToHoursText(item.minutes) }}</text>
            </view>
          </view>
        </scroll-view>
      </view>
    </wd-popup>
  </view>
</template>

<style lang="scss" scoped>
.page-wrap {
  padding: 20rpx;
  color: #303133;
}

.header-card {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  margin-bottom: 16rpx;
  padding: 20rpx 24rpx;
  border-radius: 16rpx;
  background: var(--wot-color-bg-container, #fff);
}

.header-sub {
  font-size: 26rpx;
  color: #606266;
}

.header-actions {
  display: flex;
  justify-content: flex-end;
}

.rules-card {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  margin-bottom: 16rpx;
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: #f0f7ff;
  border: 1px solid #d6e4ff;
}

.rules-title {
  font-size: 26rpx;
  font-weight: 600;
  color: #1d4ed8;
  margin-bottom: 4rpx;
}

.rules-item {
  font-size: 22rpx;
  line-height: 1.5;
  color: #4b5563;
}

.empty-tip {
  padding: 80rpx 0;
  text-align: center;
  color: #909399;
  font-size: 28rpx;
}

.table-scroll {
  width: 100%;
}

.hours-table {
  min-width: 2560rpx;
  border: 1px solid #dcdfe6;
  border-radius: 12rpx;
  overflow: hidden;
  background: #fff;
  color: #303133;
}

.thr,
.trow {
  display: flex;
  align-items: stretch;
  border-bottom: 1px solid var(--wot-color-border-light, #ebeef5);
}

.trow:last-child {
  border-bottom: none;
}

.thr.head {
  background: #f5f7fa;
  font-weight: 600;
  color: #303133;
}

.c-idx,
.c-name,
.c-code,
.c-num,
.c-ex,
.c-type,
.c-time,
.c-wages,
.c-remark {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12rpx 8rpx;
  font-size: 24rpx;
  text-align: center;
  box-sizing: border-box;
  border-right: 1px solid #ebeef5;
  word-break: break-all;
  color: #303133;
}

.trow > .c-ex:last-child,
.thr > .c-ex:last-child {
  border-right: none;
}

.c-idx {
  width: 80rpx;
}

.c-name {
  width: 140rpx;
}

.c-code {
  width: 180rpx;
}

.c-num {
  width: 110rpx;
}

.c-total {
  color: #1d4ed8;
  font-weight: 600;
}

.c-wages {
  width: 160rpx;
}

.c-remark {
  width: 240rpx;
}

.c-ex {
  width: 160rpx;
  flex-direction: column;
  gap: 4rpx;
}

.c-type {
  width: 90rpx;
}

.c-time {
  width: 260rpx;
}

.c-compare {
  flex-shrink: 0;
  width: 930rpx;
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--wot-color-border-light, #ebeef5);
}

.compare-title {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8rpx;
  font-size: 24rpx;
  color: #303133;
  font-weight: 600;
  border-bottom: 1px solid #ebeef5;
}

.compare-cols,
.compare-row {
  display: flex;
  flex: 1;
  min-height: 64rpx;
}

.compare-row + .compare-row {
  border-top: 1px solid var(--wot-color-border-light, #ebeef5);
}

.compare-cols .c-ex,
.compare-row .c-ex {
  border-right: none;
}

.link {
  color: #1d4ed8;
}

.danger {
  color: #cf1322;
}

.ex-item {
  font-size: 22rpx;
  line-height: 1.3;
  color: inherit;
}

.popup-panel {
  padding: 28rpx 24rpx 32rpx;
}

.popup-title {
  display: block;
  margin-bottom: 20rpx;
  font-size: 30rpx;
  font-weight: 600;
  color: #303133;
  text-align: center;
}

.popup-empty {
  padding: 48rpx 0;
  text-align: center;
  color: #909399;
  font-size: 26rpx;
}

.popup-scroll {
  max-height: 60vh;
}

.popup-table {
  border: 1px solid #ebeef5;
  border-radius: 12rpx;
  overflow: hidden;
}

.popup-head,
.popup-row {
  display: flex;
  align-items: stretch;
  border-bottom: 1px solid #ebeef5;
}

.popup-row:last-child {
  border-bottom: none;
}

.popup-head {
  background: #f5f7fa;
  font-weight: 600;
}

.p-addr,
.p-time,
.p-type,
.p-lot,
.p-line,
.p-range,
.p-mins {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14rpx 8rpx;
  font-size: 22rpx;
  text-align: center;
  box-sizing: border-box;
  word-break: break-all;
  border-right: 1px solid #ebeef5;
  color: #303133;
}

.popup-head .p-addr,
.popup-head .p-time,
.popup-head .p-type,
.popup-head .p-lot,
.popup-head .p-line,
.popup-head .p-range,
.popup-head .p-mins {
  border-right-color: #e4e7ed;
}

.p-addr {
  flex: 1.2;
}

.p-time {
  flex: 1;
  border-right: none;
}

.p-type {
  width: 80rpx;
  font-weight: 600;
}

.p-type.type-0 {
  color: #15803d;
}

.p-type.type-1 {
  color: #b91c1c;
}

.p-type.type-2 {
  color: #0f766e;
}

.p-lot {
  width: 150rpx;
}

.p-line {
  width: 90rpx;
}

.p-range {
  flex: 1;
}

.p-mins {
  width: 90rpx;
  border-right: none;
}

.status-section {
  margin-top: 28rpx;
  padding-bottom: 24rpx;
}

.status-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16rpx;
  padding: 0 4rpx;
}

.status-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #1f2937;
}

.status-meta {
  font-size: 22rpx;
  color: #6b7280;
}

.status-empty {
  padding: 48rpx 0;
  text-align: center;
  color: #909399;
  font-size: 26rpx;
  background: #fff;
  border-radius: 16rpx;
  border: 1px solid #ebeef5;
}

.status-board {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.line-card {
  padding: 20rpx;
  border-radius: 16rpx;
  background: #17324c;
  border: 1px solid rgba(126, 184, 232, 0.16);
  box-shadow: 0 10rpx 24rpx rgba(0, 0, 0, 0.12);
}

.line-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 16rpx;
}

.head-main {
  min-width: 0;
  flex: 1;
}

.lot {
  display: inline-block;
  margin-right: 12rpx;
  margin-bottom: 8rpx;
  padding: 4rpx 12rpx;
  border-radius: 8rpx;
  background: #1f6f9f;
  color: #fff;
  font-size: 22rpx;
  font-weight: 600;
}

.name {
  color: #f3f7fb;
  font-size: 26rpx;
  font-weight: 600;
  line-height: 1.4;
}

.alarm {
  display: flex;
  align-items: center;
  max-width: 46%;
  padding: 10rpx 14rpx;
  border-radius: 12rpx;
  background: rgba(245, 108, 108, 0.12);
  border: 1px solid rgba(245, 108, 108, 0.35);
}

.lamp {
  width: 16rpx;
  height: 16rpx;
  margin-right: 10rpx;
  border-radius: 50%;
  background: #ff4d4f;
  box-shadow: 0 0 8rpx #ff4d4f;
}

.alarm-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.alarm-reason {
  color: #ffb4b4;
  font-size: 22rpx;
  font-weight: 600;
}

.alarm-meta {
  margin-top: 4rpx;
  color: #c9a0a0;
  font-size: 20rpx;
}

.line-body {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.leader {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 12rpx 20rpx;
  padding: 14rpx 16rpx;
  border-radius: 12rpx;
  background: rgba(8, 20, 34, 0.45);
}

.line-no {
  font-size: 34rpx;
  font-weight: 700;
  color: #7ad3ff;
}

.leader-name {
  font-size: 24rpx;
  color: #fff;
}

.leader-time {
  font-size: 20rpx;
  color: #8ea2bd;
}

.check-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}

.cell {
  min-width: calc(20% - 8rpx);
  flex: 1 1 calc(20% - 8rpx);
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8rpx;
  font-size: 20rpx;
  color: #fff;
}

.cell.done {
  background: #3bb54a;
}

.cell.todo {
  background: rgba(255, 255, 255, 0.08);
  color: #8ea2bd;
}

.people-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10rpx 12rpx;
  min-height: 56rpx;
  padding-top: 10rpx;
  border-top: 1px dashed rgba(255, 255, 255, 0.1);
}

.person {
  padding: 6rpx 14rpx;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
}

.person-name {
  font-size: 20rpx;
  color: #c5d4e6;
}

.person--male {
  background: rgba(79, 195, 247, 0.16);
}

.person--male .person-name {
  color: #4fc3f7;
}

.person--female {
  background: rgba(244, 143, 177, 0.16);
}

.person--female .person-name {
  color: #f48fb1;
}

.people-empty {
  color: #7d90a8;
  font-size: 22rpx;
}

.metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10rpx 16rpx;
  padding: 14rpx 16rpx;
  border-radius: 12rpx;
  background: rgba(8, 20, 34, 0.45);
}

.metric {
  display: flex;
  justify-content: space-between;
  gap: 12rpx;
}

.metric-label {
  font-size: 20rpx;
  color: #8ea2bd;
}

.metric-value {
  font-size: 20rpx;
  font-weight: 600;
  color: #e8f3ff;
  text-align: right;
  word-break: break-all;
}
</style>
