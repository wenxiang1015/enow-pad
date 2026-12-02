<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { TableData } from '@/types/common/tableData'
import type { PackagingProtection } from '@/types/qc/packagingProtection'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import http from '@/utils/request'
import { formatDateParam } from '@/utils/tools'

definePage({
  name: 'mesLotPackagingList',
  style: {
    navigationBarTitleText: '包装防护列表',
  },
})

const toast = useGlobalToast()
const { isLandscape } = useIsLandscape()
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
  productName: '',
  status: '',
})
const dataArray = ref<PackagingProtection[]>([])
const total = ref(0)
const showWorkDatePicker = ref(false)
const showSailingsPicker = ref(false)
const showStatusPicker = ref(false)
const sailingsOptions: Options[] = [
  { value: '0', label: '白班' },
  { value: '1', label: '晚班' },
]
const statusOptions = reactive<Options[]>([
  { label: '待审核', value: '0' },
  { label: '审核中', value: '1' },
  { label: '已通过', value: '2' },
  { label: '已驳回', value: '3' },
])

const workDateText = computed(() => formatDateParam(queryParams.workDate))
const getList = async () => {
  btnLoading.value = true
  try {
    const params = {
      ...queryParams,
      workDate: workDateText.value,
    }
    const listRes = await http.get('/qc/packagingProtection/list', params) as TableData<PackagingProtection>
    dataArray.value = listRes?.rows ?? []
    total.value = listRes?.total ?? 0
  }
  finally {
    btnLoading.value = false
  }
}

const navigateToSave = (row: PackagingProtection) => {
  uni.navigateTo({
    url: '/pagesQc/mesLot/packaging/save',
    success: (res) => {
      res.eventChannel.emit('init', row.id)
    },
  })
}
const submitAudit = async (row: PackagingProtection) => {
  if (!row.id)
    return
  btnLoading.value = true
  try {
    const res: ApiResult<any> = await http.put('/qc/packagingProtection/submitAudit', {
      id: row.id,
    })
    if (res.code === 200) {
      toast.success('提交成功')
      await getList()
    }
    else {
      toast.error(res.msg || '提交失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}
const cancelAudit = async (row: PackagingProtection) => {
  if (!row.id)
    return
  btnLoading.value = true
  try {
    const res: ApiResult<any> = await http.put('/qc/packagingProtection/cancelAudit', {
      id: row.id,
    })
    if (res.code === 200) {
      toast.success('撤销成功')
      await getList()
    }
    else {
      toast.error(res.msg || '撤销失败')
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
  queryParams.lotNo = ''
  queryParams.lotCode = ''
  queryParams.workDate = ''
  queryParams.sailings = ''
  queryParams.lineNo = ''
  queryParams.productNo = ''
  queryParams.productName = ''
  queryParams.status = ''
  await handleQuery()
}

const pageChange = async (e: any) => {
  queryParams.pageNum = e.value
  await getList()
}

onLoad(async () => {
  uni.$on('refreshMesLotPackaging', getList)
  await getList()
})

onUnload(() => {
  uni.$off('refreshMesLotPackaging', getList)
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

  <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="110">
    <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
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
      <wd-form-item title="品名" prop="productName">
        <wd-input v-model="queryParams.productName" />
      </wd-form-item>
      <wd-form-item
        title="审核状态"
        prop="status"
        is-link
        :value="getOptionsLabel(statusOptions, queryParams.status)"
        @click="showStatusPicker = true"
      />
    </view>
    <view class="search-form__actions">
      <view class="search-form__actions-left">
        <text class="data-source-tip">
          数据来自线长生产每日班次提报记录
        </text>
      </view>
      <view class="search-form__actions-right">
        <wd-button size="small" @click="resetQuery">
          重置
        </wd-button>
        <wd-button size="small" @click="handleQuery">
          查询
        </wd-button>
      </view>
    </view>
  </wd-form>

  <AppTable :data="dataArray">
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
    <wd-table-column prop="stage" label="阶段" align="center" :width="140" />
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
    <wd-table-column prop="createTime" label="创建时间" align="center" :width="150" />
    <AppTableActionsColumn :width="160">
      <template #default="{ row }">
        <view v-if="['0', '3'].includes(row.status)" @click="navigateToSave(row)">
          <wd-icon name="edit" color="var(--wot-text-secondary)" />
        </view>
        <wd-button
          v-if="['0', '3'].includes(row.status)"
          size="mini"
          variant="text"
          :loading="btnLoading"
          @click.stop="submitAudit(row)"
        >
          <text class="ali-icon ali-tubiao_tijiao" />
        </wd-button>
        <wd-button
          v-if="row.status === '1'"
          size="mini"
          variant="text"
          :loading="btnLoading"
          @click.stop="cancelAudit(row)"
        >
          <text class="ali-icon ali-chexiao" />
        </wd-button>
      </template>
    </AppTableActionsColumn>
  </AppTable>

  <wd-pagination v-model="queryParams.pageNum" :total="total" @change="pageChange" />
</template>

<style lang="scss" scoped>
.show_search_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}

.data-source-tip {
  flex: 1;
  font-size: 24rpx;
  line-height: 1.5;
  color: var(--wot-warning-main, #e6a23c);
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
