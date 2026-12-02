<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { EquipmentExceptionRecord } from '@/types/production/equipmentExceptionRecord'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { dayLineContextDisplay, resolveDayLineId } from '@/utils/mesLotDayLineContext'
import { resolvePageQueryParam } from '@/utils/pageContext'
import http from '@/utils/request'

definePage({
  name: 'equipmentExceptionList',
  style: {
    navigationBarTitleText: '异常',
  },
})

const toast = useGlobalToast()
const btnLoading = ref(false)
const processContext = reactive<MesLotDayLine>({})
const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  lotDayId: undefined as number | undefined,
})
const dataArray = ref<EquipmentExceptionRecord[]>([])
const total = ref(0)

const contextDisplay = computed(() => dayLineContextDisplay(processContext))

const formatDateTime = (value?: string) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : value
}

const getList = async () => {
  if (!queryParams.lotDayId)
    return
  btnLoading.value = true
  try {
    const res = await http.get<TableData<EquipmentExceptionRecord>>('/sc/equipmentExceptionRecord/list', { ...queryParams })
    dataArray.value = res?.rows ?? []
    total.value = res?.total ?? 0
  }
  finally {
    btnLoading.value = false
  }
}

const applyDayLine = async (item: MesLotDayLine) => {
  if (!item?.id)
    return
  Object.assign(processContext, item)
  queryParams.lotDayId = item.id
  queryParams.pageNum = 1
  await getList()
}

const loadDayLineById = async (id: number) => {
  try {
    const res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (res.code === 200 && res.data)
      await applyDayLine(res.data)
    else
      toast.error(res.msg || '加载线长报工信息失败')
  }
  catch (err) {
    console.error('[equipmentException] load day line failed', err)
    toast.error('加载线长报工信息失败')
  }
}

const applyDayLinePayload = async (payload: MesLotDayLine | number) => {
  const id = resolveDayLineId(payload)
  if (id)
    await loadDayLineById(id)
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const navigateToSave = (row?: EquipmentExceptionRecord) => {
  if (row?.id) {
    uni.navigateTo({
      url: `/pagesProd/equipmentException/save?id=${row.id}`,
      success: (res) => {
        res.eventChannel.emit('init', row.id)
      },
    })
    return
  }
  uni.setStorageSync('equipmentExceptionSaveContext', { ...processContext })
  uni.navigateTo({
    url: `/pagesProd/equipmentException/save?lotDayId=${processContext.id ?? ''}`,
    success: (res) => {
      res.eventChannel.emit('initContext', { ...processContext })
    },
  })
}

const handleDelete = async (row: EquipmentExceptionRecord) => {
  if (!row.id)
    return
  const modalRes = await uni.showModal({
    title: '提示',
    content: `是否确认删除异常记录编号为"${row.id}"的数据项？`,
  })
  if (!modalRes.confirm)
    return

  btnLoading.value = true
  try {
    const res = await http.delete<ApiResult<unknown>>(`/sc/equipmentExceptionRecord/delete/${row.id}`)
    if (res.code === 200) {
      toast.success('删除成功')
      await getList()
    }
    else {
      toast.error(res.msg || '删除失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

let eventChannel: UniApp.EventChannel | null = null

onLoad((options) => {
  uni.$on('refreshEquipmentException', getList)
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', applyDayLinePayload)

  const lotDayId = resolvePageQueryParam(options as Record<string, unknown>, 'lotDayId')
    || resolvePageQueryParam(options as Record<string, unknown>, 'id')
  if (lotDayId)
    void loadDayLineById(lotDayId)
})

onUnload(() => {
  uni.$off('refreshEquipmentException', getList)
  eventChannel?.off('init', applyDayLinePayload)
  eventChannel = null
})
</script>

<template>
  <view class="context-card">
    <view class="context-row">
      <text class="context-label">生产线</text>
      <view class="context-value">{{ contextDisplay.equipmentNo }}</view>
    </view>
    <view class="context-row">
      <text class="context-label">生产批</text>
      <view class="context-value">{{ contextDisplay.lotNo }}</view>
    </view>
    <view class="context-row">
      <text class="context-label">品号</text>
      <view class="context-value">{{ contextDisplay.itemCode }}</view>
    </view>
    <view class="context-row">
      <text class="context-label">品名</text>
      <view class="context-value">{{ contextDisplay.itemName }}</view>
    </view>
    <view class="context-row">
      <text class="context-label">批号</text>
      <view class="context-value">{{ contextDisplay.batchNumber }}</view>
    </view>
  </view>

  <view class="show_search_row">
    <wd-button size="small" plain @click="navigateToSave()">
      新增
    </wd-button>
    <wd-button size="small" :loading="btnLoading" @click="getList">
      刷新
    </wd-button>
  </view>

  <wd-table :data="dataArray">
    <wd-table-column prop="abnormalTime" label="提报时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDateTime(row.abnormalTime) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="abnormalReason" label="异常描述" align="left" :width="220" />
    <wd-table-column prop="submitter" label="提报人" align="center" :width="120" />
    <wd-table-column prop="normalTime" label="设备正常时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDateTime(row.normalTime) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="evaluation" label="评价" align="center" :width="100" />
    <wd-table-column prop="remark" label="评语" align="left" :width="180" />
    <wd-table-column prop="id" label="操作" align="center" :width="160">
      <template #value="{ row }">
        <wd-button size="small" @click="navigateToSave(row)">
          修改
        </wd-button>
        <wd-button size="small" custom-class="delete-btn" @click="handleDelete(row)">
          删除
        </wd-button>
      </template>
    </wd-table-column>
  </wd-table>

  <wd-pagination v-model="queryParams.pageNum" :total="total" @change="pageChange" />
</template>

<style lang="scss" scoped>
.context-card {
  margin-bottom: 20rpx;
  padding: 20rpx 24rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-card, #fff);
}

.context-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  line-height: 1.8;
}

.context-label {
  flex-shrink: 0;
  min-width: 120rpx;
  color: var(--wot-text-secondary, #969799);
}

.context-value {
  flex: 1;
  color: var(--wot-text-primary, #323233);
  word-break: break-all;
}

.show_search_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  margin-bottom: 20rpx;
}
</style>
