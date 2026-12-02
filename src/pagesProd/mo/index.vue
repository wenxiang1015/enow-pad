<script setup lang="ts">
import type { Options } from '@/types/common/options'
import type { OrderProductionSchedule } from '@/types/order/orderProductionSchedule'
import { onLoad, onPullDownRefresh } from '@dcloudio/uni-app'
import { listOrderSchedule } from '@/api/order/schedule'
import { useIsLandscape } from '@/composables/useIsLandscape'
import dayjs from 'dayjs'
import { formatDateParam, getOptionsLabel, navTo } from '@/utils/tools'

definePage({
  name: 'orderScheduleMo',
  style: {
    navigationBarTitleText: '工单',
    enablePullDownRefresh: true,
  },
})

const { isLandscape } = useIsLandscape()
const btnLoading = ref(false)
const showSearch = ref(true)
const showMb005Picker = ref(false)
const showTa011Picker = ref(false)
const showScheduleDatePicker = ref(false)
const total = ref(0)
const dataArray = ref<OrderProductionSchedule[]>([])
const scheduleDateRange = ref<[string | number, string | number]>(['', ''])

const factoryOptions: Options[] = [
  { label: '宜侬', value: 'COMPANY_YN' },
  { label: '瀛彩', value: 'COMPANY_YC' },
]

const mb005Options: Options[] = [
  { label: '原料', value: '105' },
  { label: '包材', value: '104' },
  { label: '半成品', value: '103' },
  { label: '裸装品', value: '102' },
  { label: '成品', value: '101' },
]

const ta011Options: Options[] = [
  { label: '未生产', value: '1' },
  { label: '已发料', value: '2' },
  { label: '生产中', value: '3' },
  { label: '已完工', value: 'Y' },
  { label: '指定完工', value: 'y' },
]

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  natureType: 1,
  workOrderNo: '',
  productNo: '',
  productName: '',
  customerOrderNo: '',
  sapOrderNo: '',
  customerName: '',
  mb005: '',
  ta011: '',
})

const formatDate = (value?: string) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD') : value
}

const getList = async () => {
  btnLoading.value = true
  try {
    const params: Record<string, unknown> = {
      pageNum: queryParams.pageNum,
      pageSize: queryParams.pageSize,
      natureType: queryParams.natureType,
      workOrderNo: queryParams.workOrderNo || undefined,
      productNo: queryParams.productNo || undefined,
      productName: queryParams.productName || undefined,
      customerOrderNo: queryParams.customerOrderNo || undefined,
      sapOrderNo: queryParams.sapOrderNo || undefined,
      customerName: queryParams.customerName || undefined,
      mb005: queryParams.mb005 || undefined,
      ta011: queryParams.ta011 || undefined,
    }
    const beginScheduleTime = formatDateParam(scheduleDateRange.value[0])
    const endScheduleTime = formatDateParam(scheduleDateRange.value[1])
    if (beginScheduleTime && endScheduleTime) {
      params['params[beginScheduleTime]'] = beginScheduleTime
      params['params[endScheduleTime]'] = endScheduleTime
    }

    const res = await listOrderSchedule(params)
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
  queryParams.workOrderNo = ''
  queryParams.productNo = ''
  queryParams.productName = ''
  queryParams.customerOrderNo = ''
  queryParams.sapOrderNo = ''
  queryParams.customerName = ''
  queryParams.mb005 = ''
  queryParams.ta011 = ''
  scheduleDateRange.value = ['', '']
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const handleRefresh = async () => {
  await getList()
  uni.stopPullDownRefresh()
}

const resolveMoNo = (row: OrderProductionSchedule) => row.code || row.workOrderNo || ''

const viewIssueReceipt = (row: OrderProductionSchedule) => {
  const moNo = resolveMoNo(row)
  if (!moNo)
    return
  navTo(`/pagesE10/issueReceipt/doc?moNo=${encodeURIComponent(moNo)}`)
}

const viewIssueMaterial = (row: OrderProductionSchedule) => {
  const moNo = resolveMoNo(row)
  if (!moNo)
    return
  navTo(`/pagesE10/issueReceipt/item?moNo=${encodeURIComponent(moNo)}`)
}

const scheduleDateText = computed(() => {
  const begin = formatDateParam(scheduleDateRange.value[0])
  const end = formatDateParam(scheduleDateRange.value[1])
  if (!begin && !end)
    return ''
  return `${begin || ''}--${end || ''}`
})

onLoad(async () => {
  await getList()
})

onPullDownRefresh(handleRefresh)
</script>

<template>
  <wd-select-picker
    v-model="queryParams.mb005"
    v-model:visible="showMb005Picker"
    type="radio"
    :columns="mb005Options"
  />
  <wd-select-picker
    v-model="queryParams.ta011"
    v-model:visible="showTa011Picker"
    type="radio"
    :columns="ta011Options"
  />
  <wd-datetime-picker
    v-model="scheduleDateRange"
    v-model:visible="showScheduleDatePicker"
  />

  <view class="show_search_row">
    <wd-button size="small" plain @click="showSearch = !showSearch">
      {{ showSearch ? '收起筛选' : '展开筛选' }}
    </wd-button>
    <wd-button size="small" :loading="btnLoading" @click="getList">
      刷新
    </wd-button>
  </view>

  <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="110">
    <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
      <wd-form-item title="工单号" prop="workOrderNo">
        <wd-input v-model="queryParams.workOrderNo" placeholder="请输入工单号" />
      </wd-form-item>
      <wd-form-item title="品号" prop="productNo">
        <wd-input v-model="queryParams.productNo" placeholder="请输入品号" />
      </wd-form-item>
      <wd-form-item title="品名" prop="productName">
        <wd-input v-model="queryParams.productName" placeholder="请输入品名" />
      </wd-form-item>
      <wd-form-item
        title="类型"
        :value="getOptionsLabel(mb005Options, queryParams.mb005)"
        is-link
        prop="mb005"
        @click="showMb005Picker = true"
      />
      <wd-form-item
        title="工单状态"
        :value="getOptionsLabel(ta011Options, queryParams.ta011)"
        is-link
        prop="ta011"
        @click="showTa011Picker = true"
      />
      <wd-form-item title="客户订单号" prop="customerOrderNo">
        <wd-input v-model="queryParams.customerOrderNo" placeholder="请输入客户订单号" />
      </wd-form-item>
      <wd-form-item title="sap订单号" prop="sapOrderNo">
        <wd-input v-model="queryParams.sapOrderNo" placeholder="请输入sap订单号" />
      </wd-form-item>
      <wd-form-item title="客户名称" prop="customerName">
        <wd-input v-model="queryParams.customerName" placeholder="请输入客户名称" />
      </wd-form-item>
      <wd-form-item
        title="排班时间"
        :value="scheduleDateText"
        is-link
        @click="showScheduleDatePicker = true"
      />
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
    <wd-table-column prop="code" label="工单号" fixed align="center" :width="150">
      <template #value="{ row }">
        {{ row.code || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="factory" label="工厂" align="center" :width="80">
      <template #value="{ row }">
        {{ getOptionsLabel(factoryOptions, row.factory || '') || row.factory || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="productNo" label="品号" align="center" :width="100">
      <template #value="{ row }">
        {{ row.productNo || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="productName" label="品名" align="left" :width="200">
      <template #value="{ row }">
        {{ row.productName || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="sapOrderNo" label="sap订单号" align="center" :width="150">
      <template #value="{ row }">
        {{ row.sapOrderNo || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="customerName" label="客户名称" align="left" :width="160">
      <template #value="{ row }">
        {{ row.customerName || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="customerOrderNo" label="客户订单号" align="center" :width="140">
      <template #value="{ row }">
        {{ row.customerOrderNo || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="mb005" label="类型" align="center" :width="90">
      <template #value="{ row }">
        {{ getOptionsLabel(mb005Options, row.mb005 || '') || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="ta011" label="ERP状态" align="center" :width="100">
      <template #value="{ row }">
        {{ getOptionsLabel(ta011Options, row.ta011 || '') || row.ta011 || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="scheduleTime" label="开单日期" align="center" :width="110">
      <template #value="{ row }">
        {{ formatDate(row.scheduleTime) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="planNums" label="计划数量" align="center" :width="100">
      <template #value="{ row }">
        {{ row.planNums ?? '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="ta017" label="ERP入库" align="center" :width="100">
      <template #value="{ row }">
        {{ row.ta017 ?? '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="planStartTimeActual" label="实际开始" align="center" :width="110">
      <template #value="{ row }">
        {{ formatDate(row.planStartTimeActual) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="planFinishedTimeActual" label="实际完成" align="center" :width="110">
      <template #value="{ row }">
        {{ formatDate(row.planFinishedTimeActual) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="createBy" label="创建人" align="center" :width="90">
      <template #value="{ row }">
        {{ row.createBy || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="createTime" label="创建时间" align="center" :width="110">
      <template #value="{ row }">
        {{ formatDate(row.createTime) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="action" label="操作" align="center" :width="180">
      <template #value="{ row }">
        <view class="action-btns">
          <wd-button size="small" @click="viewIssueReceipt(row)">
            领料单
          </wd-button>
          <wd-button size="small" @click="viewIssueMaterial(row)">
            物料
          </wd-button>
        </view>
      </template>
    </wd-table-column>
  </wd-table>

  <wd-pagination v-model="queryParams.pageNum" :total="total" @change="pageChange" />
</template>

<style lang="scss" scoped>
.show_search_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  margin-bottom: 20rpx;
}

.action-btns {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  flex-wrap: wrap;
}
</style>
