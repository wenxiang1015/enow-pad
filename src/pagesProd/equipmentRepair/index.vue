<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { EquipmentExceptionRecord } from '@/types/production/equipmentExceptionRecord'
import type { EquipmentRepairRecord } from '@/types/production/equipmentRepairRecord'
import { onLoad, onPullDownRefresh, onShow, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import http from '@/utils/request'
import { scanCode } from '@/utils/scanCode'

definePage({
  name: 'equipmentRepairIndex',
  style: {
    navigationBarTitleText: '设备维修记录',
    enablePullDownRefresh: true,
  },
})

const toast = useGlobalToast()
const { isLandscape } = useIsLandscape()
const btnLoading = ref(false)
const showSearch = ref(false)
const showManual = ref(false)
const manualCode = ref('')
const showException = ref(false)
const pendingCode = ref('')
const selectedExceptionId = ref('0')
const exceptionOptions = ref<EquipmentExceptionRecord[]>([])
const total = ref(0)
const dataArray = ref<EquipmentRepairRecord[]>([])

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  equipmentCode: '',
  equipmentName: '',
  status: '',
})

const statusOptions = [
  { value: '', label: '全部' },
  { value: '0', label: '待维修' },
  { value: '2', label: '待确认' },
  { value: '1', label: '已完成' },
]

const statusText = (status?: string | number) => {
  const code = String(status ?? '')
  if (code === '1')
    return '已完成'
  if (code === '2')
    return '待确认'
  return '待维修'
}

const actionText = (status?: string | number) => {
  const code = String(status ?? '')
  if (code === '0')
    return '完成'
  if (code === '2')
    return '通知'
  return '查看'
}

const formatDateTime = (value?: string | number) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : String(value)
}

const getList = async () => {
  btnLoading.value = true
  try {
    const res = await http.get<TableData<EquipmentRepairRecord>>('/production/equipmentRepairRecord/list', { ...queryParams })
    dataArray.value = res?.rows ?? []
    total.value = res?.total ?? 0
  }
  finally {
    btnLoading.value = false
  }
}

const handleQuery = async () => {
  queryParams.pageNum = 1
  await getList()
}

const resetQuery = async () => {
  queryParams.equipmentCode = ''
  queryParams.equipmentName = ''
  queryParams.status = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const exceptionLabel = (item: EquipmentExceptionRecord) => {
  const reason = String(item.abnormalReason || '').trim()
  const shortReason = reason.length > 24 ? `${reason.slice(0, 24)}...` : reason
  return [formatDateTime(item.abnormalTime), item.lineNo, item.lotNo, item.equipmentNo, shortReason]
    .filter(part => part && part !== '-')
    .join(' ')
}

const submitCreate = async (equipmentCode: string, exceptionRecordId?: number) => {
  const payload: EquipmentRepairRecord = { equipmentCode }
  if (exceptionRecordId)
    payload.exceptionRecordId = exceptionRecordId
  const res = await http.post<ApiResult<unknown>>('/production/equipmentRepairRecord/insert', payload)
  if (res.code === 200) {
    toast.success('已提报')
    showManual.value = false
    showException.value = false
    manualCode.value = ''
    pendingCode.value = ''
    queryParams.pageNum = 1
    await getList()
    return true
  }
  toast.error(res.msg || '提报失败')
  return false
}

const prepareCreate = async (rawCode: string) => {
  const equipmentCode = rawCode.replace(/\s+/g, '')
  if (!equipmentCode) {
    toast.error('设备编号不能为空')
    return
  }
  btnLoading.value = true
  try {
    const res = await http.get<ApiResult<EquipmentExceptionRecord[]>>('/production/equipmentRepairRecord/openExceptions', { equipmentCode })
    if (res.code !== 200) {
      toast.error(res.msg || '查询异常记录失败')
      return
    }
    const list = res.data ?? []
    if (!list.length) {
      await submitCreate(equipmentCode)
      return
    }
    pendingCode.value = equipmentCode
    exceptionOptions.value = list
    selectedExceptionId.value = '0'
    showManual.value = false
    showException.value = true
  }
  finally {
    btnLoading.value = false
  }
}

const confirmException = async () => {
  if (!pendingCode.value)
    return
  const rawId = String(selectedExceptionId.value || '')
  const exceptionRecordId = rawId && rawId !== '0' ? Number(rawId) : undefined
  btnLoading.value = true
  try {
    await submitCreate(pendingCode.value, exceptionRecordId)
  }
  finally {
    btnLoading.value = false
  }
}

const scanCreate = async () => {
  try {
    const res = await scanCode({
      scanType: ['qrCode', 'barCode'],
    })
    const rawCode = String(res?.result || '').trim()
    if (!rawCode) {
      toast.error('未识别到设备编号')
      return
    }
    await prepareCreate(rawCode)
  }
  catch (error: unknown) {
    const errMsg = (error as { errMsg?: string })?.errMsg || ''
    if (errMsg.includes('cancel'))
      return
    showManual.value = true
    toast.error('扫码不可用，请输入设备编号')
  }
}

const submitManual = async () => {
  await prepareCreate(manualCode.value)
}

const navigateToComplete = (row: EquipmentRepairRecord) => {
  if (!row?.id)
    return
  uni.navigateTo({
    url: `/pagesProd/equipmentRepair/complete?id=${row.id}`,
  })
}

const handleRefresh = async () => {
  await getList()
  uni.stopPullDownRefresh()
}

onShow(() => {
  void getList()
})

onUnload(() => {
  uni.$off('refreshEquipmentRepair', getList)
})

onLoad(() => {
  uni.$on('refreshEquipmentRepair', getList)
})

onPullDownRefresh(handleRefresh)
</script>

<template>
  <view class="show_search_row">
    <view class="show_search_row__actions">
      <wd-button size="small" plain @click="showSearch = !showSearch">
        {{ showSearch ? '收起筛选' : '展开筛选' }}
      </wd-button>
      <wd-button size="small" :loading="btnLoading" @click="scanCreate">
        扫码提报
      </wd-button>
      <wd-button size="small" plain @click="showManual = true">
        输入编号
      </wd-button>
    </view>
    <wd-button size="small" :loading="btnLoading" @click="getList">
      刷新
    </wd-button>
  </view>

  <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="110">
    <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
      <wd-form-item title="设备编号">
        <wd-input v-model="queryParams.equipmentCode" placeholder="请输入设备编号" />
      </wd-form-item>
      <wd-form-item title="设备名称">
        <wd-input v-model="queryParams.equipmentName" placeholder="请输入设备名称" />
      </wd-form-item>
      <wd-form-item title="状态">
        <wd-radio-group v-model="queryParams.status" type="button">
          <wd-radio v-for="item in statusOptions" :key="item.value" :value="item.value">
            {{ item.label }}
          </wd-radio>
        </wd-radio-group>
      </wd-form-item>
    </view>
    <view class="search-form__actions">
      <wd-button size="small" plain @click="resetQuery">
        重置
      </wd-button>
      <wd-button size="small" @click="handleQuery">
        查询
      </wd-button>
    </view>
  </wd-form>

  <wd-table :data="dataArray">
    <wd-table-column prop="equipmentCode" label="设备编号" fixed align="center" :width="140" />
    <wd-table-column prop="equipmentName" label="设备名称" align="center" :width="160" />
    <wd-table-column prop="status" label="状态" align="center" :width="100">
      <template #value="{ row }">
        {{ statusText(row.status) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="exceptionReason" label="关联异常" align="left" :width="180" />
    <wd-table-column prop="createNickName" label="提报人" align="center" :width="100" />
    <wd-table-column prop="createTime" label="提报时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDateTime(row.createTime) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="repairContent" label="维修记录" align="left" :width="200" />
    <wd-table-column prop="finishNickName" label="维修人" align="center" :width="100" />
    <wd-table-column prop="finishTime" label="完成时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDateTime(row.finishTime) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="操作" align="center" :width="120">
      <template #value="{ row }">
        <wd-button size="small" @click="navigateToComplete(row)">
          {{ actionText(row.status) }}
        </wd-button>
      </template>
    </wd-table-column>
  </wd-table>

  <wd-pagination v-model="queryParams.pageNum" :total="total" @change="pageChange" />

  <wd-popup v-model="showManual" position="center" closable custom-style="border-radius: 16rpx; width: 80%;">
    <view class="manual-popup">
      <view class="manual-popup__title">
        输入设备编号
      </view>
      <wd-input v-model="manualCode" clearable placeholder="请输入或粘贴设备码" />
      <view class="manual-popup__actions">
        <wd-button plain @click="showManual = false">
          取消
        </wd-button>
        <wd-button :loading="btnLoading" @click="submitManual">
          提报
        </wd-button>
      </view>
    </view>
  </wd-popup>

  <wd-popup v-model="showException" position="center" closable custom-style="border-radius: 16rpx; width: 86%;">
    <view class="manual-popup">
      <view class="manual-popup__title">
        选择关联异常
      </view>
      <view class="exception-tip">
        可不选，直接提报
      </view>
      <scroll-view scroll-y class="exception-popup__list">
        <wd-radio-group v-model="selectedExceptionId" shape="dot">
          <wd-radio value="0">
            不关联
          </wd-radio>
          <wd-radio v-for="item in exceptionOptions" :key="item.id" :value="String(item.id)">
            {{ exceptionLabel(item) }}
          </wd-radio>
        </wd-radio-group>
      </scroll-view>
      <view class="manual-popup__actions">
        <wd-button plain @click="showException = false">
          取消
        </wd-button>
        <wd-button :loading="btnLoading" @click="confirmException">
          提报
        </wd-button>
      </view>
    </view>
  </wd-popup>
</template>

<style lang="scss" scoped>
.show_search_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  margin-bottom: 20rpx;
}

.show_search_row__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10rpx;
}

.manual-popup {
  padding: 32rpx;
}

.manual-popup__title {
  margin-bottom: 24rpx;
  font-size: 32rpx;
  font-weight: 600;
}

.manual-popup__actions {
  display: flex;
  justify-content: flex-end;
  gap: 16rpx;
  margin-top: 24rpx;
}

.exception-tip {
  margin-bottom: 16rpx;
  color: #969799;
  font-size: 24rpx;
}

.exception-popup__list {
  max-height: 50vh;
}
</style>
