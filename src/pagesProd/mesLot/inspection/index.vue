<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { CpInspection } from '@/types/qc/cpInspection'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

definePage({
  name: 'mesLotInspection',
  style: {
    navigationBarTitleText: '品质巡检',
  },
})

const toast = useGlobalToast()
const btnLoading = ref(false)
const dayId = ref<string>()
const currentDayLine = reactive<MesLotDayLine>({})
const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  lotNo: '',
  lotCode: '',
})
const dataArray = ref<CpInspection[]>([])
const total = ref(0)

const getList = async () => {
  btnLoading.value = true
  try {
    const params = {
      ...queryParams,
      dayId: dayId.value,
    }
    const res: TableData<CpInspection> = await http.get('/qc/cpInspection/list', params)
    dataArray.value = res?.rows ?? []
    total.value = res?.total ?? 0
  }
  finally {
    btnLoading.value = false
  }
}
const init = async (id: string) => {
  dayId.value = id
  const dayRes: ApiResult<MesLotDayLine> = await http.get(`/production/mesLotDayLine/${id}`)
  if (dayRes.code === 200 && dayRes.data) {
    Object.assign(currentDayLine, dayRes.data)
  }
  await getList()
}
const pageChange = async (e: any) => {
  queryParams.pageNum = e.value
  await getList()
}
const navigateToSave = (row?: CpInspection) => {
  uni.navigateTo({
    url: '/pagesProd/mesLot/inspection/save',
    success: (res) => {
      if (row) {
        res.eventChannel.emit('init', Number(row?.id))
      }
      else {
        res.eventChannel.emit('initItem', Number(dayId.value))
      }
    },
  })
}
const handleDelete = async (row: CpInspection) => {
  if (!row.id)
    return
  uni.showModal({
    title: '提示',
    content: `是否确认删除品质巡检编号为"${row.id}"的数据项？`,
    success: async (modalRes) => {
      if (!modalRes.confirm)
        return
      btnLoading.value = true
      try {
        const res: ApiResult<any> = await http.delete(`/qc/cpInspection/${row.id}`)
        if (res.code === 200) {
          toast.success('删除成功')
          await getList()
          uni.$emit('refreshMesLot')
        }
        else {
          toast.error(res.msg || '删除失败')
        }
      }
      finally {
        btnLoading.value = false
      }
    },
  })
}

let eventChannel: UniApp.EventChannel | null = null

onLoad(() => {
  uni.$on('refreshMesLotInspection', getList)
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)
})

onUnload(() => {
  uni.$off('refreshMesLotInspection', getList)
  eventChannel?.off('init', init)
  eventChannel = null
})
</script>

<template>
  <view class="page-wrap">
    <view class="summary-card">
      <view class="summary-grid">
        <view class="info-box">
          <view class="info-item">
            <view class="info-item-label">
              生产批
            </view>
            <view class="info-item-value">
              {{ currentDayLine.lotNo }}
            </view>
          </view>
        </view>
        <view class="info-box">
          <view class="info-item">
            <view class="info-item-label">
              物料批
            </view>
            <view class="info-item-value">
              {{ currentDayLine.lotCode }}
            </view>
          </view>
        </view>
        <view class="info-box">
          <view class="info-item">
            <view class="info-item-label">
              日期
            </view>
            <view class="info-item-value">
              {{ currentDayLine.workDate }}
            </view>
          </view>
        </view>
        <view class="info-box">
          <view class="info-item">
            <view class="info-item-label">
              班次
            </view>
            <view class="info-item-value">
              {{ currentDayLine.sailings }}
            </view>
          </view>
        </view>
        <view class="info-box info-box--wide">
          <view class="info-item">
            <view class="info-item-label">
              线号
            </view>
            <view class="info-item-value">
              {{ currentDayLine.lineNo }}
            </view>
          </view>
          <view class="info-item">
            <view class="info-item-label">
              品号
            </view>
            <view class="info-item-value">
              {{ currentDayLine.productNo }}
            </view>
          </view>
          <view class="info-item">
            <view class="info-item-label">
              品名
            </view>
            <view class="info-item-value">
              {{ currentDayLine.productName }}
            </view>
          </view>
        </view>
      </view>
    </view>

    <view class="action-bar">
      <wd-button size="small" block @click="navigateToSave()">
        添加
      </wd-button>
    </view>

    <view class="table-card">
      <wd-table :data="dataArray">
        <wd-table-column prop="createBy" label="填写人" align="center" :width="220" />
        <wd-table-column prop="createTime" label="填写时间" align="center" :width="220" />
        <wd-table-column prop="id" label="操作" align="center" :width="220">
          <template #value="{ row }">
            <view class="table-actions">
              <wd-button size="small" @click="navigateToSave(row)">
                修改
              </wd-button>
              <wd-button size="small" custom-class="delete-btn" @click="handleDelete(row)">
                删除
              </wd-button>
            </view>
          </template>
        </wd-table-column>
      </wd-table>
    </view>

    <view class="pagination-wrap">
      <wd-pagination v-model="queryParams.pageNum" :total="total" @change="pageChange" />
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page-wrap {
  padding: 24rpx;
  box-sizing: border-box;
  min-height: 100vh;
  background: linear-gradient(180deg, #f6f8fb 0%, #eef3f8 100%);
}

.summary-card,
.table-card {
  background: #fff;
  border-radius: 20rpx;
  padding: 24rpx;
  box-shadow: 0 8rpx 24rpx rgba(31, 45, 61, 0.08);
  border: 1rpx solid rgba(227, 232, 240, 0.9);
}

.summary-card {
  margin-bottom: 24rpx;
}

.summary-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.info-box {
  flex: 1 1 calc(50% - 8rpx);
  min-width: calc(50% - 8rpx);
  background: #f8fafc;
  border-radius: 16rpx;
  padding: 18rpx 20rpx;
  box-sizing: border-box;
  border: 1rpx solid #edf1f5;
}

.info-box--wide {
  flex-basis: 100%;
  min-width: 100%;
}

.info-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20rpx;
}

.info-item-label {
  flex-shrink: 0;
  color: #8a94a6;
  font-size: 24rpx;
  line-height: 36rpx;
}

.info-item-value {
  flex: 1;
  text-align: right;
  color: #1f2d3d;
  font-size: 26rpx;
  line-height: 36rpx;
  font-weight: 600;
  word-break: break-all;
}

.action-bar {
  margin: 24rpx 0;
}

.table-card {
  overflow: hidden;
}

.table-actions {
  display: flex;
  justify-content: center;
  gap: 16rpx;
  flex-wrap: wrap;
}

.pagination-wrap {
  display: flex;
  justify-content: center;
  padding: 24rpx 0 8rpx;
}

:deep(.delete-btn) {
  background: linear-gradient(135deg, #ff7a7a 0%, #ff4d4f 100%);
  border-color: transparent;
  color: #fff;
}

:deep(.wd-button) {
  border-radius: 999rpx;
}
</style>
