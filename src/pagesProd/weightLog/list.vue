<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { WeightLog } from '@/types/production/weightLog'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

definePage({
  name: 'weightLogList',
  style: {
    navigationBarTitleText: '称量校准',
  },
})

const toast = useGlobalToast()
const btnLoading = ref(false)
const showSearch = ref(false)
const total = ref(0)
const dataArray = ref<WeightLog[]>([])
const currentLotNo = ref('')
const currentLineNo = ref('')

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  weightNo: '',
  conclusion: '',
})

const contextDisplay = computed(() => ({
  lotNo: currentLotNo.value || '-',
  lineNo: currentLineNo.value || '-',
}))

const formatDate = (value?: string) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD') : value
}

const getList = async () => {
  btnLoading.value = true
  try {
    const params: Record<string, unknown> = { ...queryParams }
    if (currentLotNo.value)
      params.lotNo = currentLotNo.value
    if (currentLineNo.value)
      params.lineNo = currentLineNo.value
    const res = await http.get<TableData<WeightLog>>('/production/weightLog/list', params)
    dataArray.value = res?.rows ?? []
    total.value = res?.total ?? 0
  }
  finally {
    btnLoading.value = false
  }
}

const init = async (mesLotId: number, lineNo?: string) => {
  btnLoading.value = true
  try {
    currentLineNo.value = lineNo || ''
    const res = await http.get<ApiResult<{ lotNo?: string }>>(`/production/mesLot/${mesLotId}`)
    if (res.code === 200 && res.data) {
      currentLotNo.value = res.data.lotNo || ''
      await getList()
    }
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
  queryParams.weightNo = ''
  queryParams.conclusion = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const navigateToSave = (row?: WeightLog) => {
  if (row?.id) {
    uni.navigateTo({
      url: `/pagesProd/weightLog/save?id=${row.id}`,
      success: (res) => {
        res.eventChannel.emit('init', Number(row.id))
      },
    })
    return
  }
  uni.navigateTo({
    url: `/pagesProd/weightLog/save?lotNo=${encodeURIComponent(currentLotNo.value)}&lineNo=${encodeURIComponent(currentLineNo.value)}`,
    success: (res) => {
      if (currentLotNo.value)
        res.eventChannel.emit('initItem', currentLotNo.value, currentLineNo.value)
    },
  })
}

const handleDelete = async (row: WeightLog) => {
  if (!row.id)
    return
  const modalRes = await uni.showModal({
    title: '提示',
    content: `是否确认删除称量校准编号为"${row.id}"的数据项？`,
  })
  if (!modalRes.confirm)
    return

  btnLoading.value = true
  try {
    const res = await http.delete<ApiResult<unknown>>(`/production/weightLog/${row.id}`)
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

onLoad(() => {
  uni.$on('refreshWeightLog', getList)
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)

  setTimeout(() => {
    if (!currentLotNo.value)
      void getList()
  }, 0)
})

onUnload(() => {
  uni.$off('refreshWeightLog', getList)
  eventChannel?.off('init', init)
  eventChannel = null
})
</script>

<template>
  <view v-if="currentLotNo" class="context-card">
    <view class="context-row">
      <text class="context-label">生产批</text>
      <text class="context-value">{{ contextDisplay.lotNo }}</text>
    </view>
    <view class="context-row">
      <text class="context-label">线号</text>
      <text class="context-value">{{ contextDisplay.lineNo }}</text>
    </view>
  </view>

  <view class="show_search_row">
    <wd-button size="small" plain @click="showSearch = !showSearch">
      {{ showSearch ? '收起筛选' : '展开筛选' }}
    </wd-button>
    <view class="toolbar-actions">
      <wd-button size="small" plain @click="navigateToSave()">
        新增
      </wd-button>
      <wd-button size="small" :loading="btnLoading" @click="getList">
        刷新
      </wd-button>
    </view>
  </view>

  <wd-form v-if="showSearch" :model="queryParams" :title-width="110">
    <wd-form-item title="码码编号">
      <wd-input v-model="queryParams.weightNo" placeholder="请输入码码编号" />
    </wd-form-item>
    <wd-form-item title="结论">
      <wd-input v-model="queryParams.conclusion" placeholder="请输入结论" />
    </wd-form-item>
    <view class="search-actions">
      <wd-button size="small" plain @click="resetQuery">
        重置
      </wd-button>
      <wd-button size="small" @click="handleQuery">
        查询
      </wd-button>
    </view>
  </wd-form>

  <wd-table :data="dataArray">
    <wd-table-column prop="lotNo" label="生产批" align="center" :width="100" />
    <wd-table-column prop="lineNo" label="线号" align="center" :width="90" />
    <wd-table-column prop="equipmentId" label="设备主键" align="center" :width="90" />
    <wd-table-column prop="weightNo" label="码码编号" align="center" :width="100" />
    <wd-table-column prop="weightValue" label="码码重量" align="center" :width="90" />
    <wd-table-column prop="workDate" label="日期" align="center" :width="110">
      <template #value="{ row }">
        {{ formatDate(row.workDate) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="conclusion" label="结论" align="center" :width="90" />
    <wd-table-column prop="confirmer" label="确认人" align="center" :width="90" />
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

.toolbar-actions {
  display: flex;
  gap: 10rpx;
}

.search-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10rpx;
  padding: 0 24rpx 20rpx;
}
</style>
