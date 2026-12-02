<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { WorkReportForm } from '@/types/production/workReportForm'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'
import { formatDurationHours } from '@/utils/number'
import { dayLineContextDisplay, resolveDayLineId } from '@/utils/mesLotDayLineContext'
import { resolvePageQueryParam } from '@/utils/pageContext'

definePage({
  name: 'workReportList',
  style: {
    navigationBarTitleText: '报工',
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
const dataArray = ref<WorkReportForm[]>([])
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
    const res = await http.get<TableData<WorkReportForm>>('/sc/workReport/list', { ...queryParams })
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
    console.error('[workReport] load day line failed', err)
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

const navigateToSave = (row?: WorkReportForm) => {
  if (row?.id) {
    uni.navigateTo({ url: `/pagesProd/workReport/save?id=${row.id}` })
    return
  }
  uni.navigateTo({ url: `/pagesProd/workReport/save?lotDayId=${processContext.id ?? ''}` })
}

const handleDelete = async (row: WorkReportForm) => {
  if (!row.id)
    return
  const modalRes = await uni.showModal({
    title: '提示',
    content: `是否确认删除报工记录编号为"${row.id}"的数据项？`,
  })
  if (!modalRes.confirm)
    return

  btnLoading.value = true
  try {
    const res = await http.delete<ApiResult<unknown>>(`/sc/workReport/delete/${row.id}`)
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
  uni.$on('refreshWorkReport', getList)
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
  uni.$off('refreshWorkReport', getList)
  eventChannel?.off('init', applyDayLinePayload)
  eventChannel = null
})
</script>

<template>
  <view class="context-card">
    <view class="context-row">
      <text class="context-label">生产线</text>
      <text class="context-value">{{ contextDisplay.equipmentNo }}</text>
    </view>
    <view class="context-row">
      <text class="context-label">生产批</text>
      <text class="context-value">{{ contextDisplay.lotNo }}</text>
    </view>
    <view class="context-row">
      <text class="context-label">批号</text>
      <text class="context-value">{{ contextDisplay.batchNumber }}</text>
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

  <view class="show_search_row">
    <wd-button size="small" plain @click="navigateToSave()">
      新增
    </wd-button>
    <wd-button size="small" :loading="btnLoading" @click="getList">
      刷新
    </wd-button>
  </view>

  <wd-table :data="dataArray">
    <wd-table-column prop="workerReport" label="报工人" align="center" :width="120" />
    <wd-table-column prop="reportedQuantity" label="报工数量" align="center" :width="120" />
    <wd-table-column prop="productionDuration" label="生产时长" align="center" :width="120">
      <template #value="{ row }">
        {{ formatDurationHours(row.productionDuration) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="startTime" label="开始时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDateTime(row.startTime) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="createTime" label="创建时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDateTime(row.createTime) }}
      </template>
    </wd-table-column>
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
