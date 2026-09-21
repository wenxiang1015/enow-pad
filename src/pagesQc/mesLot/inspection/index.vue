<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { TableData } from '@/types/common/tableData'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { MesLotBcpItem } from '@/types/production/mesLotBcp'
import type { CpInspection } from '@/types/qc/cpInspection'
import type { E10Lot } from '@/types/qc/e10Lot'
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
const saveRemarkLoading = ref(false)
const dayLineFormRef = ref()
const refreshItemsLoading = ref(false)
const dayId = ref<string>()
const currentDayLine = reactive<MesLotDayLine>({})
const currentE10LotId = ref<number>()
const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  lotNo: '',
  lotCode: '',
})
const dataArray = ref<CpInspection[]>([])
const total = ref(0)
const itemArray = ref<any[]>([])
const hasDropTest = computed(() => itemArray.value.some(item => String(item.label ?? '').includes('单品跌落测试')))
const isFilledNum = (value: unknown) => value !== null && value !== undefined && value !== ''
const hasSamplingNums = computed(() => isFilledNum(currentDayLine.wgNums) && isFilledNum(currentDayLine.gnNums))
const bcpArrayData = computed<MesLotBcpItem[]>(() => {
  if (!currentDayLine.bcpArray)
    return []
  try {
    const list = JSON.parse(currentDayLine.bcpArray) as MesLotBcpItem[]
    return Array.isArray(list) ? list : []
  }
  catch {
    return []
  }
})
const formatCellValue = (value: unknown) => {
  if (value === null || value === undefined || value === '')
    return '-'
  return String(value)
}
const DROP_TEST_REMARK_DEFAULT = '50公分跌倒一次，10pcs合格'
const applyDropTestRemarkDefault = () => {
  if (hasDropTest.value && !currentDayLine.remark)
    currentDayLine.remark = DROP_TEST_REMARK_DEFAULT
}
const sailingsOptions: Options[] = [
  { value: '0', label: '白班' },
  { value: '1', label: '晚班' },
]

const saveRemark = async () => {
  if (!dayId.value)
    return

  saveRemarkLoading.value = true
  try {
    const res: ApiResult<any> = await http.put('/production/mesLotDayLine', {
      id: dayId.value,
      remark: currentDayLine.remark,
    })
    if (res.code === 200)
      toast.success('保存成功')
    else
      toast.error(res.msg || '保存失败')
  }
  finally {
    saveRemarkLoading.value = false
  }
}
const submitAudit = async () => {
  btnLoading.value = true
  try {
    const res: ApiResult<any> = await http.put('/production/mesLotDayLine/submitAudit', {
      id: dayId.value,
      remark: currentDayLine.remark,
    })
    if (res.code === 200) {
      toast.success('提交成功')
      uni.navigateBack({ delta: 1 })
      uni.$emit('refreshMesLotDay')
    }
    else {
      toast.error(res.msg || '提交失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}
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
const loadMaterialLot = async () => {
  currentE10LotId.value = undefined
  itemArray.value = []
  if (!currentDayLine.lotNo)
    return

  const e10LotRes: ApiResult<E10Lot> = await http.get('/qc/e10Lot/getByParams', {
    lotNo: currentDayLine.lotNo,
    lotCode: currentDayLine.lotCode,
  })
  if (e10LotRes.code === 200 && e10LotRes.data?.id) {
    currentE10LotId.value = e10LotRes.data.id
    itemArray.value = e10LotRes.data.itemArray ? JSON.parse(e10LotRes.data.itemArray) : []
  }
}
const reloadDayLine = async () => {
  if (!dayId.value)
    return

  const dayRes: ApiResult<MesLotDayLine> = await http.get(`/production/mesLotDayLine/${dayId.value}`)
  if (dayRes.code === 200 && dayRes.data)
    Object.assign(currentDayLine, dayRes.data)

  await loadMaterialLot()
  applyDropTestRemarkDefault()
}
const navigateToLotSave = () => {
  if (!currentE10LotId.value) {
    toast.error('未找到物料批信息，无法修改')
    return
  }

  uni.navigateTo({
    url: '/pagesQc/mesLot/lot/save',
    success: (res) => {
      res.eventChannel.emit('init', currentE10LotId.value, currentDayLine)
    },
  })
}
const handleRefreshItems = () => {
  if (!currentE10LotId.value) {
    toast.error('未找到物料批信息，无法更新检验项目')
    return
  }

  uni.showModal({
    title: '提示',
    content: '是否强制更新该物料批的检验项目？',
    success: async (modalRes) => {
      if (!modalRes.confirm)
        return

      refreshItemsLoading.value = true
      try {
        const res: ApiResult<any> = await http.put(`/qc/e10Lot/refreshItems/${currentE10LotId.value}`)
        if (res.code === 200)
          toast.success('检验项目更新成功')
        else
          toast.error(res.msg || '检验项目更新失败')
      }
      finally {
        refreshItemsLoading.value = false
      }
    },
  })
}
const init = async (id: string) => {
  dayId.value = id
  const dayRes: ApiResult<MesLotDayLine> = await http.get(`/production/mesLotDayLine/${id}`)
  if (dayRes.code === 200 && dayRes.data)
    Object.assign(currentDayLine, dayRes.data)

  await loadMaterialLot()
  applyDropTestRemarkDefault()
  await getList()
}
const pageChange = async (e: any) => {
  queryParams.pageNum = e.value
  await getList()
}
const navigateToSave = (row?: CpInspection) => {
  uni.navigateTo({
    url: '/pagesQc/mesLot/inspection/save',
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
  uni.$on('refreshMesLot', reloadDayLine)
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)
})

onUnload(() => {
  uni.$off('refreshMesLotInspection', getList)
  uni.$off('refreshMesLot', reloadDayLine)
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
        <view class="info-box info-box--lot-code" @click="navigateToLotSave">
          <view class="info-item">
            <view class="info-item-label">
              物料批
            </view>
            <view class="info-item-value-row">
              <view class="info-item-value info-item-value--lot-code">
                {{ currentDayLine.lotCode }}
              </view>
              <wd-button
                size="mini"
                variant="text"
                icon="loop"
                :loading="refreshItemsLoading"
                :disabled="!currentE10LotId"
                @click.stop="handleRefreshItems"
              />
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
              {{ getOptionsLabel(sailingsOptions, currentDayLine.sailings) }}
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

      <view v-if="bcpArrayData.length" class="bcp-table-wrap">
        <view class="section-title">
          半成品物料批
        </view>
        <wd-table :data="bcpArrayData">
          <wd-table-column prop="itemCode" label="品号" align="center" :width="140">
            <template #value="{ row }">
              {{ formatCellValue(row.itemCode) }}
            </template>
          </wd-table-column>
          <wd-table-column prop="lotCode" label="批号" align="center" :width="160">
            <template #value="{ row }">
              {{ formatCellValue(row.lotCode) }}
            </template>
          </wd-table-column>
          <wd-table-column prop="md001" label="裸品" align="center" :width="160">
            <template #value="{ row }">
              {{ formatCellValue(row.md001) }}
            </template>
          </wd-table-column>
          <wd-table-column prop="unit" label="单位" align="center" :width="80">
            <template #value="{ row }">
              {{ formatCellValue(row.unit) }}
            </template>
          </wd-table-column>
          <wd-table-column prop="gravity" label="比重" align="center" :width="80">
            <template #value="{ row }">
              {{ formatCellValue(row.gravity) }}
            </template>
          </wd-table-column>
          <wd-table-column prop="upperLimit" label="上限" align="center" :width="80">
            <template #value="{ row }">
              {{ formatCellValue(row.upperLimit) }}
            </template>
          </wd-table-column>
          <wd-table-column prop="lowerLimit" label="下限" align="center" :width="80">
            <template #value="{ row }">
              {{ formatCellValue(row.lowerLimit) }}
            </template>
          </wd-table-column>
        </wd-table>
      </view>
    </view>

    <template v-if="hasSamplingNums">
    <view class="action-bar">
      <wd-button size="small" block @click="navigateToSave()">
        添加
      </wd-button>
    </view>

    <view class="table-card">
      <wd-table :data="dataArray">
        <wd-table-column prop="opNo" label="工序" align="center" :width="220">
          <template #value="{ row }">
            <text
              class="op-tag"
              :class="{
                'op-tag--gz': row.opNo === 'GZ',
                'op-tag--bz': row.opNo === 'BZ',
              }"
            >
              {{ row.opNo || '-' }}
            </text>
          </template>
        </wd-table-column>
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

    <wd-form ref="dayLineFormRef" :model="currentDayLine" :title-width="110" custom-class="day-line-form">
      <wd-form-item :title="hasDropTest ? '跌落24H' : '备注'" prop="remark">
        <wd-textarea v-model="currentDayLine.remark" placeholder="请输入备注" auto-height />
      </wd-form-item>
    </wd-form>

    <view class="footer-actions">
      <wd-button
        size="mini"
        :loading="saveRemarkLoading"
        @click="saveRemark"
      >
        保存
      </wd-button>
      <wd-button
        v-if="['0', '3'].includes(currentDayLine.status)"
        size="mini"
        :loading="btnLoading"
        @click="submitAudit"
      >
        提交审核
        <text class="ali-icon ali-tubiao_tijiao" />
      </wd-button>
    </view>
    </template>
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

.bcp-table-wrap {
  margin-top: 20rpx;
  padding-top: 20rpx;
  border-top: 1rpx solid #edf1f5;
}

.section-title {
  margin-bottom: 16rpx;
  color: #1f2d3d;
  font-size: 28rpx;
  font-weight: 600;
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

.info-box--lot-code {
  background: #f0f6ff;
  border-color: #c8dcff;
}

.info-item-value--lot-code {
  color: #2f6bff;
}

.info-item-value-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8rpx;
  flex: 1;
  min-width: 0;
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

.op-tag {
  display: inline-block;
  padding: 4rpx 20rpx;
  border-radius: 8rpx;
  font-size: 24rpx;
  font-weight: 600;
}

.op-tag--gz {
  color: var(--wot-primary-main);
  background-color: var(--wot-fill-color-light, #f5f7fa);
  border: 1rpx solid var(--wot-primary-main);
}

.op-tag--bz {
  color: var(--wot-success-main);
  background-color: var(--wot-success-surface);
  border: 1rpx solid var(--wot-success-main);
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

:deep(.day-line-form) {
  margin: 16rpx 0 0;
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: var(--wot-fill-color-light, #f5f7fa);
  border: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
}

.footer-actions {
  display: flex;
  gap: 16rpx;
  margin: 24rpx 0;

  :deep(.wd-button) {
    flex: 1;
  }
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
