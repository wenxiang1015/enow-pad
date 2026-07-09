<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { TableData } from '@/types/common/tableData'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

interface JsonValue {
  conclusion?: string
}

definePage({
  name: 'mesLotDayList',
  style: {
    navigationBarTitleText: '生产排班列表',
  },
})

const toast = useGlobalToast()
const btnLoading = ref(false)
const showSearch = ref(true)
const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  lotNo: '',
  lotCode: '',
  workDate: '',
  sailings: '',
  lineNo: '',
  productNo: '',
  status: '',
})
const dataArray = ref<MesLotDayLine[]>([])
const total = ref(0)
const showWorkDatePicker = ref(false)
const showSailingsPicker = ref(false)
const showStatusPicker = ref(false)
const sailingsOptions: Options[] = [
  { value: '0', label: '白班' },
  { value: '1', label: '晚班' },
]
const auditTypeOptions = reactive([
  { label: '开线', value: 'open', nums: 0 },
  { label: '首件', value: 'first', nums: 0 },
  { label: '清线', value: 'close', nums: 0 },
  { label: '所有', value: '', nums: 0 },
])
const currentType = ref<string>('')
const statusOptions = reactive<Options[]>([
  { label: '待审核', value: '0' },
  { label: '审核中', value: '1' },
  { label: '已通过', value: '2' },
  { label: '已驳回', value: '3' },
])

const getJsonConclution = (value?: string) => {
  if (!value)
    return ''
  try {
    return (JSON.parse(value) as JsonValue).conclusion || ''
  }
  catch {
    return ''
  }
}
const navigateTo = (row: MesLotDayLine, type: string) => {
  uni.navigateTo({
    url: '/pagesProd/mesLot/day/df',
    success: (res) => {
      const params = {
        id: row.id,
        type,
        auditFlag: false,
      }
      if (hasRole('app:production:qc') && type !== 'rev') {
        params.auditFlag = true
      }
      res.eventChannel.emit('init', params)
    },
  })
}
const navigateToInspection = (row: MesLotDayLine) => {
  uni.navigateTo({
    url: '/pagesProd/mesLot/inspection/index',
    success: (res) => {
      res.eventChannel.emit('init', row.id)
    },
  })
}
const workDateText = computed(() => {
  if (!queryParams.workDate)
    return ''
  if (typeof queryParams.workDate === 'number')
    return dayjs(queryParams.workDate).format('YYYY-MM-DD')
  return queryParams.workDate
})
const getList = async () => {
  btnLoading.value = true
  try {
    const params = {
      ...queryParams,
      auditType: currentType.value,
    }
    const [listRes, countRes] = await Promise.all([
      http.get('/production/mesLotDayLine/list', params) as Promise<TableData<MesLotDayLine>>,
      http.get('/production/mesLotDayLine/auditTypeCount', params) as Promise<Record<string, number>>,
    ])
    dataArray.value = listRes?.rows ?? []
    total.value = listRes?.total ?? 0
    if (countRes.code === 200 && countRes.data) {
      const data = countRes.data as Record<string, number>
      for (const item of auditTypeOptions) {
        item.nums = data[item.value] || 0
      }
    }
  }
  finally {
    btnLoading.value = false
  }
}
const cancelAudit = async (row: MesLotDayLine) => {
  btnLoading.value = true
  try {
    const res: ApiResult<any> = await http.put('/production/mesLotDayLine/cancelAudit', { id: row.id })
    if (res.code === 200) {
      toast.success('撤销成功')
      await getList()
    }
  }
  catch (error) {
    console.log(error)
    btnLoading.value = false
  }
  finally {
    btnLoading.value = false
  }
}
const handleQuery = async () => {
  queryParams.pageNum = 1
  await getList()
}

const currentTypeChange = async () => {
  await handleQuery()
}

const resetQuery = async () => {
  queryParams.lotNo = ''
  queryParams.lotCode = ''
  queryParams.workDate = ''
  queryParams.sailings = ''
  queryParams.lineNo = ''
  queryParams.productNo = ''
  currentType.value = ''
  await handleQuery()
}

const pageChange = async (e: any) => {
  queryParams.pageNum = e.value
  await getList()
}

onLoad(async () => {
  uni.$on('refreshMesLotDay', getList)
  await getList()
})

onUnload(() => {
  uni.$off('refreshMesLotDay', getList)
})
</script>

<template>
  <wd-select-picker
    v-model="queryParams.status"
    v-model:visible="showStatusPicker"
    type="radio"
    :columns="statusOptions"
  />
  <wd-select-picker
    v-model="queryParams.sailings"
    v-model:visible="showSailingsPicker"
    type="radio"
    :columns="sailingsOptions"
  />
  <wd-datetime-picker
    v-model="queryParams.workDate"
    v-model:visible="showWorkDatePicker"
    type="date"
  />
  <view class="show_search_row">
    <wd-button size="small" plain @click="showSearch = !showSearch">
      {{ showSearch ? '收起筛选' : '展开筛选' }}
    </wd-button>
    <view>
      <wd-button size="small" :loading="btnLoading" @click="handleQuery">
        刷新
      </wd-button>
    </view>
  </view>

  <wd-form v-if="showSearch" :model="queryParams" :title-width="110">
    <wd-form-item title="生产批" prop="lotNo">
      <wd-input v-model="queryParams.lotNo" />
    </wd-form-item>
    <wd-form-item title="物料批" prop="lotCode">
      <wd-input v-model="queryParams.lotCode" />
    </wd-form-item>
    <wd-form-item
      title="日期"
      prop="workDate"
      is-link
      :value="workDateText"
      @click="showWorkDatePicker = true"
    />
    <wd-form-item
      title="班次"
      :value="getOptionsLabel(sailingsOptions, queryParams.sailings)"
      is-link
      prop="sailings"
      @click="showSailingsPicker = true"
    />
    <wd-form-item title="线号" prop="lineNo">
      <wd-input v-model="queryParams.lineNo" />
    </wd-form-item>
    <wd-form-item title="品号" prop="productNo">
      <wd-input v-model="queryParams.productNo" />
    </wd-form-item>
    <wd-form-item
      title="审核状态"
      prop="status"
      is-link
      :value="getOptionsLabel(statusOptions, queryParams.status)"
      @click="showStatusPicker = true"
    />
    <view class="filter-actions">
      <wd-radio-group v-model="currentType" type="button" @change="currentTypeChange">
        <wd-badge
          v-for="item in auditTypeOptions"
          :key="item.value || 'all'"
          custom-class="badge"
          :value="item.nums"
        >
          <wd-radio :value="item.value">
            {{ item.label }}
          </wd-radio>
        </wd-badge>
      </wd-radio-group>
      <view class="filter-actions-right">
        <wd-button size="small" @click="resetQuery">
          重置
        </wd-button>
        <wd-button size="small" @click="handleQuery">
          查询
        </wd-button>
      </view>
    </view>
  </wd-form>

  <wd-table :data="dataArray">
    <wd-table-column prop="lotNo" label="生产批" fixed align="center" :width="160" />
    <wd-table-column prop="lotCode" label="物料批" align="center" :width="160" />
    <wd-table-column prop="workDate" label="日期" align="center" :width="140" />
    <wd-table-column prop="sailings" label="班次" align="center" width="120px">
      <template #value="{ row: item }">
        {{ getOptionsLabel(sailingsOptions, item.sailings) || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="lineNo" label="线号" align="center" :width="120" />
    <wd-table-column prop="productNo" label="品号" align="center" :width="120" />
    <wd-table-column prop="productName" label="品名" align="center" :width="320" />
    <wd-table-column prop="opNo" label="作业站" align="center" :width="80" />
    <wd-table-column prop="openJson" label="开线" align="center" :width="80">
      <template #value="{ row }">
        <view @click="navigateTo(row, 'open')">
          <wd-icon v-if="getJsonConclution(row.openJson) === '符合'" name="check" color="var(--wot-success-main)" />
          <wd-icon v-else-if="getJsonConclution(row.openJson) === '不符合'" name="close" color="var(--wot-danger-main)" />
          <wd-icon v-else-if="row.openJson" name="stamp" color="var(--wot-warning-main)" />
          <wd-icon v-else name="edit" color="var(--wot-text-secondary)" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="firstJson" label="首件" align="center" :width="80">
      <template #value="{ row }">
        <view @click="navigateTo(row, 'first')">
          <wd-icon v-if="getJsonConclution(row.firstJson) === '符合'" name="check" color="var(--wot-success-main)" />
          <wd-icon v-else-if="getJsonConclution(row.firstJson) === '不符合'" name="close" color="var(--wot-danger-main)" />
          <wd-icon v-else-if="row.firstJson" name="stamp" color="var(--wot-warning-main)" />
          <wd-icon v-else name="edit" color="var(--wot-text-secondary)" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column
      v-if="hasRole('app:production:qc')"
      prop=""
      label="品质巡检"
      align="center"
      width="100"
    >
      <template #value="{ row }">
        <view v-if="['101', '102'].includes(row.mb005) && row.opNo">
          <wd-button
            v-if="row.status === '1'"
            size="mini"
            variant="text"
            :loading="btnLoading"
            @click="cancelAudit(row)"
          >
            <text class="ali-icon ali-chexiao" />
          </wd-button>
          <wd-icon v-else-if="['0', '3'].includes(row.status)" name="edit" color="var(--wot-text-secondary)" @click="navigateToInspection(row)" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="closeJson" label="清线" align="center" :width="80">
      <template #value="{ row }">
        <view @click="navigateTo(row, 'close')">
          <wd-icon v-if="getJsonConclution(row.closeJson) === '符合'" name="check" color="var(--wot-success-main)" />
          <wd-icon v-else-if="getJsonConclution(row.closeJson) === '不符合'" name="close" color="var(--wot-danger-main)" />
          <wd-icon v-else-if="row.closeJson" name="stamp" color="var(--wot-warning-main)" />
          <wd-icon v-else name="edit" color="var(--wot-text-secondary)" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="status" label="审核状态" align="center" :width="120">
      <template #value="{ row }">
        <text
          class="status-tag"
          :class="{
            'status-pending': row.status === '0',
            'status-auditing': row.status === '1',
            'status-pass': row.status === '2',
            'status-reject': row.status === '3',
          }"
        >
          {{ getOptionsLabel(statusOptions, row.status) || '-' }}
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="fqUser" label="发起人" align="center" :width="120" />
    <wd-table-column prop="fqTime" label="发起时间" align="center" :width="180" />
    <wd-table-column prop="shUser" label="审核人" align="center" :width="120" />
    <wd-table-column prop="shTime" label="审核时间" align="center" :width="180" />
    <wd-table-column prop="rejectReason" label="驳回原因" align="center" :width="120" />

    <!-- <wd-table-column prop="createBy" label="创建人" align="center" :width="120" /> -->
    <wd-table-column prop="createTime" label="创建时间" align="center" :width="220" />
  </wd-table>

  <wd-pagination v-model="queryParams.pageNum" :total="total" @change="pageChange" />
</template>

<style lang="scss" scoped>
.show_search_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}

.filter-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20rpx;
}

.filter-actions-right {
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.status-pending {
  color: var(--wot-warning-main);
}

.status-auditing {
  color: var(--wot-primary-main);
}

.status-pass {
  color: var(--wot-success-main);
}

.status-reject {
  color: var(--wot-danger-main);
}
</style>
