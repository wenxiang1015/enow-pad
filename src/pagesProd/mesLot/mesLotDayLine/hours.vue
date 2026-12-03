<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { SysHrUser } from '@/types/hr/sysHrUser'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { FaceRecognizedUser } from '@/types/face/faceStatus'
import type { MesUserHours } from '@/types/production/mesUserHours'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { recognizeFaces } from '@/api/face'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { divide } from '@/utils/number'
import { resolveDayLineId } from '@/utils/mesLotDayLineContext'
import { resolvePageQueryParam } from '@/utils/pageContext'
import http from '@/utils/request'
import { scanCode } from '@/utils/scanCode'

definePage({
  name: 'mesLotDayLineHours',
  style: {
    navigationBarTitleText: '上下工',
  },
})

interface UserOption extends Options {
  nickName?: string
}

const HOURS_DEPT_ID = 593

const toast = useGlobalToast()
const btnLoading = ref(false)
const lotDayId = ref<number>()
const processContext = reactive<MesLotDayLine>({})
const hoursList = reactive<MesUserHours[]>([])
const userOptions = ref<UserOption[]>([])
const showUserPicker = ref(false)
const showTimePicker = ref(false)
const activeIndex = ref(0)
const timeField = ref<'startTime' | 'endTime'>('startTime')
const timePickerValue = ref<number>(Date.now())
const userPickerValue = ref('')
const scanning = ref(false)

const contextDisplay = computed(() => ({
  lineNo: processContext.lineNo || '-',
  lotNo: processContext.lotNo || '-',
  lotCode: processContext.lotCode || '-',
  itemCode: processContext.itemCode || processContext.productNo || '-',
  itemName: processContext.itemName || processContext.productName || '-',
}))

const formatDateTime = (value?: string) => {
  if (!value)
    return '请选择'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : value
}

const toPickerMs = (value?: string) => {
  if (!value)
    return Date.now()
  const date = dayjs(value)
  return date.isValid() ? date.valueOf() : Date.now()
}

const formatPickerDatetime = (value: string | number) => {
  if (typeof value === 'number')
    return dayjs(value).format('YYYY-MM-DD HH:mm:ss')
  const str = String(value || '').trim()
  if (/^\d+$/.test(str)) {
    const num = Number(str)
    const ms = str.length <= 10 ? num * 1000 : num
    return dayjs(ms).format('YYYY-MM-DD HH:mm:ss')
  }
  const date = dayjs(str)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : ''
}

const hoursText = (row: MesUserHours) => {
  const start = row.startTime ? dayjs(row.startTime) : null
  const end = row.endTime ? dayjs(row.endTime) : null
  if (!start?.isValid() || !end?.isValid() || !end.isAfter(start))
    return '-'
  const minutes = divide(end.valueOf() - start.valueOf(), 60000)
  return divide(minutes, 60).round(2).toFixed(2)
}

const unwrapUserList = (res: SysHrUser[] | ApiResult<SysHrUser[]> | undefined): SysHrUser[] => {
  if (!res)
    return []
  return Array.isArray(res) ? res : (res.data ?? [])
}

const loadUserOptions = async () => {
  const res = await http.get<SysHrUser[] | ApiResult<SysHrUser[]>>(
    '/hr/user/allIncumbency',
    { deptId: HOURS_DEPT_ID },
    { skipLoading: true },
  )
  userOptions.value = unwrapUserList(res)
    .filter(item => item.userCode)
    .map(item => ({
      value: item.userCode || '',
      label: `${item.userCode || ''} ${item.nickName || item.userName || ''}`.trim(),
      nickName: item.nickName || item.userName || '',
    }))
}

const loadHours = async () => {
  if (!lotDayId.value)
    return
  const res = await http.get<ApiResult<MesUserHours[]>>('/production/mesUserHours/list', {
    lotDayId: lotDayId.value,
  })
  hoursList.length = 0
  hoursList.push(...(res?.data || []))
}

const applyDayLine = async (item?: MesLotDayLine | number) => {
  if (typeof item === 'number') {
    await loadDayLineById(item)
    return
  }
  const id = resolveDayLineId(item)
  if (!id)
    return
  if (item)
    Object.assign(processContext, item)
  lotDayId.value = id
  await loadHours()
}

const loadDayLineById = async (id: number) => {
  try {
    let res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/verification/${id}`)
    if (!(res.code === 200 && res.data))
      res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (res.code === 200 && res.data)
      await applyDayLine(res.data)
    else
      toast.error(res.msg || '加载生产批班次失败')
  }
  catch (err) {
    console.error('[mesLotDayLine hours] load day line failed', err)
    toast.error('加载生产批班次失败')
  }
}

const addRow = () => {
  hoursList.push({
    lotDayId: lotDayId.value,
    userCode: '',
    nickName: '',
    startTime: '',
    endTime: '',
  })
}

const nowText = () => dayjs().format('YYYY-MM-DD HH:mm:ss')

const workDateText = () => {
  const date = processContext.workDate
  if (date) {
    const parsed = dayjs(date)
    if (parsed.isValid())
      return parsed.format('YYYY-MM-DD')
  }
  return dayjs().format('YYYY-MM-DD')
}

const isOpenRow = (row: MesUserHours) => !!row.startTime && !row.endTime

const findOpenRowIndex = (userCode: string) => {
  for (let i = hoursList.length - 1; i >= 0; i--) {
    if (String(hoursList[i].userCode || '') === String(userCode) && isOpenRow(hoursList[i]))
      return i
  }
  return -1
}

const resolveRecognizedUser = (user: FaceRecognizedUser) => {
  const option = userOptions.value.find((item) => {
    if (user.userCode && String(item.value) === String(user.userCode))
      return true
    return false
  })
  const userCode = String(option?.value || user.userCode || '').trim()
  if (!userCode)
    return null
  return {
    userCode,
    nickName: option?.nickName || user.nickName || user.userName || '',
  }
}

const persistHours = async (stay = false) => {
  if (!lotDayId.value) {
    toast.error('未找到生产批班次')
    return false
  }
  const rows = hoursList.filter(row => row.userCode || row.nickName || row.startTime || row.endTime)
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    if (!row.userCode) {
      toast.error(`第${i + 1}行请选择工号`)
      return false
    }
    if (!row.nickName) {
      toast.error(`第${i + 1}行请完善姓名`)
      return false
    }
    if (!row.startTime) {
      toast.error(`第${i + 1}行请选择开始时间`)
      return false
    }
    if (row.endTime) {
      const start = dayjs(row.startTime)
      const end = dayjs(row.endTime)
      if (!end.isAfter(start)) {
        toast.error(`第${i + 1}行结束时间必须晚于开始时间`)
        return false
      }
    }
  }
  btnLoading.value = true
  try {
    const payload = rows.map(row => ({
      userCode: row.userCode,
      nickName: row.nickName,
      startTime: row.startTime,
      endTime: row.endTime || undefined,
    }))
    const res = await http.post<ApiResult<unknown>>(`/production/mesUserHours/saveBatch/${lotDayId.value}`, payload)
    if (res.code === 200) {
      if (stay) {
        await loadHours()
      }
      else {
        toast.success('保存成功')
        uni.navigateBack()
      }
      return true
    }
    toast.error(res.msg || '保存失败')
    return false
  }
  finally {
    btnLoading.value = false
  }
}

const clockInPerson = async (userCode: string, nickName: string) => {
  if (findOpenRowIndex(userCode) >= 0) {
    toast.show(`${nickName || userCode}已在岗`)
    return false
  }
  hoursList.push({
    lotDayId: lotDayId.value,
    userCode,
    nickName,
    startTime: nowText(),
    endTime: '',
  })
  const saved = await persistHours(true)
  if (saved)
    toast.success(`上工：${nickName || userCode}`)
  return saved
}

const applyFaceClock = async (users: FaceRecognizedUser[]) => {
  const okNames: string[] = []
  const skipNames: string[] = []
  for (const user of users) {
    const resolved = resolveRecognizedUser(user)
    if (!resolved) {
      skipNames.push(user.nickName || user.userName || String(user.userId))
      continue
    }
    const label = resolved.nickName || resolved.userCode
    if (findOpenRowIndex(resolved.userCode) >= 0) {
      skipNames.push(`${label}已在岗`)
      continue
    }
    hoursList.push({
      lotDayId: lotDayId.value,
      userCode: resolved.userCode,
      nickName: resolved.nickName,
      startTime: nowText(),
      endTime: '',
    })
    okNames.push(label)
  }
  if (!okNames.length) {
    toast.show(skipNames.length ? skipNames.join('；') : '未匹配到可登记人员')
    return
  }
  const saved = await persistHours(true)
  if (saved)
    toast.success(`上工：${okNames.join('、')}`)
}

const scanFace = () => {
  if (scanning.value || btnLoading.value)
    return
  if (!lotDayId.value) {
    toast.error('未找到生产批班次')
    return
  }
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['camera'],
    success: async (res) => {
      const path = res.tempFilePaths?.[0]
      if (!path)
        return
      scanning.value = true
      try {
        const rec = await recognizeFaces(path, { limit: 0, predictionCount: 1 })
        if (rec?.code !== 200) {
          toast.error(rec?.msg || '识别失败')
          return
        }
        const users = rec.data?.users || []
        if (!users.length) {
          toast.show((rec.data?.faceCount || 0) > 0 ? '未匹配到已录入员工' : '未检测到人脸，请重新拍摄')
          return
        }
        await applyFaceClock(users)
      }
      catch (e: any) {
        toast.error(e?.message || e?.msg || '识别失败')
      }
      finally {
        scanning.value = false
      }
    },
    fail: (err) => {
      if (String(err?.errMsg || '').includes('cancel'))
        return
      toast.error('打开相机失败，请检查摄像头权限')
    },
  })
}

const scanLaborBadge = async () => {
  if (scanning.value || btnLoading.value)
    return
  if (!lotDayId.value) {
    toast.error('未找到生产批班次')
    return
  }
  try {
    const res = await scanCode({
      scanType: ['qrCode', 'barCode'],
    })
    const scan = String(res?.result || '').trim()
    if (!scan) {
      toast.error('未识别到工牌')
      return
    }
    scanning.value = true
    try {
      const apiRes = await http.get<ApiResult<{ productionCode?: string, userName?: string }>>(
        '/production/mesUserHours/laborByBadge',
        { scan, date: workDateText() },
      )
      if (apiRes?.code !== 200 || !apiRes.data) {
        toast.error(apiRes?.msg || '未找到劳务工信息')
        return
      }
      const userCode = String(apiRes.data.productionCode || '').trim()
      const nickName = String(apiRes.data.userName || '').trim()
      if (!userCode) {
        toast.error('工牌未绑定生产编号')
        return
      }
      if (!nickName) {
        toast.error('未获取到劳务工姓名')
        return
      }
      await clockInPerson(userCode, nickName)
    }
    finally {
      scanning.value = false
    }
  }
  catch (error: any) {
    if (String(error?.errMsg || '').includes('cancel'))
      return
    toast.error('扫码失败，请重试')
  }
}

const removeRow = async (index: number) => {
  hoursList.splice(index, 1)
}

const openUserPicker = (index: number) => {
  activeIndex.value = index
  userPickerValue.value = hoursList[index]?.userCode || ''
  showUserPicker.value = true
}

const onUserConfirm = () => {
  const row = hoursList[activeIndex.value]
  if (!row)
    return
  const option = userOptions.value.find(item => String(item.value) === String(userPickerValue.value))
  row.userCode = String(userPickerValue.value || '')
  row.nickName = option?.nickName || ''
}

const openTimePicker = (index: number, field: 'startTime' | 'endTime') => {
  activeIndex.value = index
  timeField.value = field
  timePickerValue.value = toPickerMs(hoursList[index]?.[field])
  showTimePicker.value = true
}

const onTimeConfirm = () => {
  const row = hoursList[activeIndex.value]
  if (!row)
    return
  row[timeField.value] = formatPickerDatetime(timePickerValue.value)
}

const submit = async () => {
  await persistHours(false)
}

let eventChannel: UniApp.EventChannel | null = null

onLoad((options) => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', applyDayLine)

  void loadUserOptions()
  const id = resolvePageQueryParam(options as Record<string, unknown>, 'lotDayId')
    || resolvePageQueryParam(options as Record<string, unknown>, 'id')
  if (id)
    void loadDayLineById(id)
})

onUnload(() => {
  eventChannel?.off('init', applyDayLine)
  eventChannel = null
})
</script>

<template>
  <wd-select-picker
    v-model="userPickerValue"
    v-model:visible="showUserPicker"
    type="radio"
    filterable
    filter-placeholder="搜索工号或姓名"
    :columns="userOptions"
    @confirm="onUserConfirm"
  />
  <wd-datetime-picker
    v-model="timePickerValue"
    v-model:visible="showTimePicker"
    type="datetime"
    @confirm="onTimeConfirm"
  />

  <view class="page-wrap">
    <view class="context-card">
      <view class="context-row">
        <text class="context-label">生产线</text>
        <text class="context-value">{{ contextDisplay.lineNo }}</text>
      </view>
      <view class="context-row">
        <text class="context-label">生产批</text>
        <text class="context-value">{{ contextDisplay.lotNo }}</text>
      </view>
      <view class="context-row">
        <text class="context-label">批号</text>
        <text class="context-value">{{ contextDisplay.lotCode }}</text>
      </view>
      <view class="context-row">
        <text class="context-label">品号</text>
        <text class="context-value">{{ contextDisplay.itemCode }}</text>
      </view>
      <view class="context-row">
        <text class="context-label">品名</text>
        <text class="context-value">{{ contextDisplay.itemName }}</text>
      </view>
    </view>

    <view class="face-actions">
      <view class="face-action" :class="{ 'is-busy': scanning || btnLoading }" @click="scanFace">
        <text class="ali-icon ali-renlianshibie face-action__icon" />
        <view class="face-action__texts">
          <text class="face-action__label">扫脸上工</text>
          <text class="face-action__sub">正式及长期劳务</text>
        </view>
      </view>
      <view class="face-action face-action--labor" :class="{ 'is-busy': scanning || btnLoading }" @click="scanLaborBadge">
        <text class="ali-icon ali-renlianshibie1 face-action__icon" />
        <view class="face-action__texts">
          <text class="face-action__label">扫码上工</text>
          <text class="face-action__sub">劳务公司</text>
        </view>
      </view>
    </view>

    <view class="hours-table">
      <view class="hours-head">
        <view class="col col-op" @click="addRow">
          <view class="icon-btn icon-btn-add">
            <wd-icon name="plus" color="#1d4ed8" size="22px" />
          </view>
        </view>
        <text class="col col-seq">序号</text>
        <text class="col col-code">工号</text>
        <text class="col col-name">姓名</text>
        <text class="col col-time">开始</text>
        <text class="col col-time">结束</text>
        <text class="col col-hours">时长(h)</text>
      </view>
      <view v-if="!hoursList.length" class="hours-empty">
        暂无工时，请点击添加
      </view>
      <view v-for="(row, index) in hoursList" :key="`${row.id || 'new'}-${index}`" class="hours-row">
        <view class="col col-op" @click="removeRow(index)">
          <view class="icon-btn icon-btn-del">
            <wd-icon name="delete" color="#cf1322" size="20px" />
          </view>
        </view>
        <text class="col col-seq">{{ index + 1 }}</text>
        <view class="col col-code" @click="openUserPicker(index)">
          <text :class="row.userCode ? 'cell-value' : 'cell-placeholder'">
            {{ row.userCode || '请选择' }}
          </text>
        </view>
        <text class="col col-name">{{ row.nickName || '-' }}</text>
        <view class="col col-time" @click="openTimePicker(index, 'startTime')">
          <text :class="row.startTime ? 'cell-value' : 'cell-placeholder'">
            {{ formatDateTime(row.startTime) }}
          </text>
        </view>
        <view class="col col-time" @click="openTimePicker(index, 'endTime')">
          <text :class="row.endTime ? 'cell-value' : 'cell-placeholder'">
            {{ formatDateTime(row.endTime) }}
          </text>
        </view>
        <text class="col col-hours">{{ hoursText(row) }}</text>
      </view>
    </view>
  </view>

  <view class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submit">
      保存
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.page-wrap {
  padding: 20rpx 24rpx 180rpx;
  color: #303133;
}

.context-card {
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: #ffffff;
  margin-bottom: 16rpx;
}

.context-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 6rpx 0;
}

.context-label {
  width: 120rpx;
  color: #606266;
  font-size: 26rpx;
}

.context-value {
  flex: 1;
  color: #303133;
  font-size: 28rpx;
  font-weight: 500;
}

.face-actions {
  display: flex;
  gap: 16rpx;
  margin-bottom: 16rpx;
}

.face-action {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  min-height: 108rpx;
  padding: 12rpx 8rpx;
  border-radius: 12rpx;
  background: #ecf5ff;
  color: #1d4ed8;
}

.face-action--labor {
  background: #fff7e6;
  color: #d46b08;
}

.face-action.is-busy {
  opacity: 0.6;
}

.face-action__icon {
  font-size: 40rpx;
}

.face-action__texts {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4rpx;
}

.face-action__label {
  font-size: 28rpx;
  font-weight: 600;
}

.face-action__sub {
  font-size: 22rpx;
  font-weight: 400;
  opacity: 0.85;
}

.hours-table {
  overflow-x: auto;
  background: #ffffff;
  border-radius: 12rpx;
}

.hours-head,
.hours-row {
  display: flex;
  align-items: center;
  min-width: 1160rpx;
  border-bottom: 1px solid #ebeef5;
}

.hours-head {
  background: #f5f7fa;
  font-size: 26rpx;
  color: #303133;
  font-weight: 600;
}

.hours-row {
  min-height: 88rpx;
  font-size: 26rpx;
  color: #303133;
}

.hours-empty {
  padding: 48rpx 0;
  text-align: center;
  color: #606266;
  font-size: 26rpx;
}

.col {
  padding: 12rpx 8rpx;
  text-align: center;
  box-sizing: border-box;
  color: inherit;
}

.col-op {
  width: 80rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48rpx;
  height: 48rpx;
  border-radius: 8rpx;
}

.icon-btn-add {
  background: #ecf5ff;
  color: #1d4ed8;
}

.icon-btn-del {
  background: #fff1f0;
  color: #cf1322;
}

.col-seq {
  width: 80rpx;
}

.col-code {
  width: 200rpx;
}

.col-name {
  width: 140rpx;
}

.col-time {
  width: 280rpx;
}

.col-hours {
  width: 120rpx;
}

.cell-value {
  color: #1d4ed8;
}

.cell-placeholder {
  color: #909399;
}

.bottom-btn {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16rpx 24rpx 32rpx;
  background: #ffffff;
  z-index: 10;
}
</style>
