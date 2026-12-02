<script setup lang="ts">
import type { Options } from '@/types/common/options'
import type { E10ArrivalItem } from '@/types/e10/e10ArrivalItem'
import { onLoad, onPullDownRefresh } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { allIssueReceiptD } from '@/api/e10/e10'
import { useIsLandscape } from '@/composables/useIsLandscape'
import { getOptionsLabel } from '@/utils/tools'

definePage({
  name: 'e10IssueReceiptList',
  style: {
    navigationBarTitleText: '领料单',
    enablePullDownRefresh: true,
  },
})

const { isLandscape } = useIsLandscape()
const btnLoading = ref(false)
const showSearch = ref(true)
const showMb005Picker = ref(false)
const showApproveStatusPicker = ref(false)
const total = ref(0)
const allData = ref<E10ArrivalItem[]>([])
const dataArray = ref<E10ArrivalItem[]>([])

const mb005Options: Options[] = [
  { label: '原料', value: '105' },
  { label: '包材', value: '104' },
  { label: '半成品', value: '103' },
  { label: '裸装品', value: '102' },
  { label: '成品', value: '101' },
]

const approveStatusOptions: Options[] = [
  { label: '已审核', value: 'Y' },
  { label: '未审核', value: 'N' },
]

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  moNo: '',
  docNo: '',
  itemCode: '',
  itemName: '',
  lotCode: '',
  mb005: '',
  approveStatus: '',
})

const formatDate = (value?: string, withTime = false) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  if (!date.isValid())
    return value
  return date.format(withTime ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD')
}

const formatIneffectiveDate = (value?: string) => {
  if (!value)
    return '-'
  if (value > '2100-01-01')
    return '永久'
  return formatDate(value)
}

const applyPage = () => {
  let list = allData.value
  if (queryParams.approveStatus) {
    list = list.filter(item => String(item.approveStatus || '') === queryParams.approveStatus)
  }
  if (queryParams.docNo) {
    const keyword = queryParams.docNo.trim()
    list = list.filter(item => String(item.docNo || '').includes(keyword))
  }
  total.value = list.length
  const start = (queryParams.pageNum - 1) * queryParams.pageSize
  dataArray.value = list.slice(start, start + queryParams.pageSize)
}

const getList = async () => {
  btnLoading.value = true
  try {
    const res = await allIssueReceiptD({
      moNo: queryParams.moNo || undefined,
      itemCode: queryParams.itemCode || undefined,
      itemName: queryParams.itemName || undefined,
      lotCode: queryParams.lotCode || undefined,
      mb005: queryParams.mb005 || undefined,
    })
    allData.value = Array.isArray(res) ? res : []
    applyPage()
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
  const keepMoNo = queryParams.moNo
  queryParams.docNo = ''
  queryParams.itemCode = ''
  queryParams.itemName = ''
  queryParams.lotCode = ''
  queryParams.mb005 = ''
  queryParams.approveStatus = ''
  queryParams.moNo = keepMoNo
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  applyPage()
}

const handleRefresh = async () => {
  await getList()
  uni.stopPullDownRefresh()
}

onLoad(async (options) => {
  if (options?.moNo)
    queryParams.moNo = decodeURIComponent(String(options.moNo))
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
    v-model="queryParams.approveStatus"
    v-model:visible="showApproveStatusPicker"
    type="radio"
    :columns="approveStatusOptions"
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
      <wd-form-item title="工单号" prop="moNo">
        <wd-input v-model="queryParams.moNo" placeholder="请输入工单号" />
      </wd-form-item>
      <wd-form-item title="领料单号" prop="docNo">
        <wd-input v-model="queryParams.docNo" placeholder="请输入领料单号" />
      </wd-form-item>
      <wd-form-item title="品号" prop="itemCode">
        <wd-input v-model="queryParams.itemCode" placeholder="请输入品号" />
      </wd-form-item>
      <wd-form-item title="品名" prop="itemName">
        <wd-input v-model="queryParams.itemName" placeholder="请输入品名" />
      </wd-form-item>
      <wd-form-item title="批号" prop="lotCode">
        <wd-input v-model="queryParams.lotCode" placeholder="请输入批号" />
      </wd-form-item>
      <wd-form-item
        title="类型"
        :value="getOptionsLabel(mb005Options, queryParams.mb005)"
        is-link
        prop="mb005"
        @click="showMb005Picker = true"
      />
      <wd-form-item
        title="审核状态"
        :value="getOptionsLabel(approveStatusOptions, queryParams.approveStatus)"
        is-link
        prop="approveStatus"
        @click="showApproveStatusPicker = true"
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
    <wd-table-column prop="docNo" label="领料单号" fixed align="center" :width="170" />
    <wd-table-column prop="moNo" label="工单号" align="center" :width="160" />
    <wd-table-column prop="itemCode" label="品号" align="center" :width="120" />
    <wd-table-column prop="itemName" label="品名" align="left" :width="280">
      <template #value="{ row }">
        {{ row.itemName || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="lotCode" label="批号" align="center" :width="120" />
    <wd-table-column prop="ineffectiveDate" label="有效期" align="center" :width="120">
      <template #value="{ row }">
        {{ formatIneffectiveDate(row.ineffectiveDate) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="mb005" label="类型" align="center" :width="90">
      <template #value="{ row }">
        {{ getOptionsLabel(mb005Options, row.mb005 || '') || row.mb005 || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="nums" label="数量" align="center" :width="90">
      <template #value="{ row }">
        {{ row.nums ?? '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="issueComment" label="领料说明" align="left" :width="240">
      <template #value="{ row }">
        {{ row.issueComment || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="approveStatus" label="审核状态" align="center" :width="100">
      <template #value="{ row }">
        {{ getOptionsLabel(approveStatusOptions, row.approveStatus || '') || row.approveStatus || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="approveBy" label="审核人" align="center" :width="100">
      <template #value="{ row }">
        {{ row.approveBy || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="approveDate" label="审核时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDate(row.approveDate, true) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="createBy" label="创建人" align="center" :width="100">
      <template #value="{ row }">
        {{ row.createBy || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="createDate" label="创建时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDate(row.createDate, true) }}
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
</style>