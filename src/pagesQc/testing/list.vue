<script setup lang="ts">
import type { Options } from '@/types/common/options'
import type { TableData } from '@/types/common/tableData'
import type { QcMaterialTesting } from '@/types/qc/materialTesting'
import { onLoad, onPullDownRefresh, onUnload } from '@dcloudio/uni-app'
import { computed, reactive, ref } from 'vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'
import { formatDateParam, getDictLabel, getDictOptions, getOptionsLabel, navTo } from '@/utils/tools'

definePage({
  name: 'qcMaterialTestingList',
  style: {
    navigationBarTitleText: '测试列表',
    enablePullDownRefresh: true,
  },
})

const TYPE_TITLE_MAP: Record<string, string> = {
  xrx: '包材相容性',
  gnx: '包材功能性',
  bzfh: '包装防护',
  gzl: '重量/净含量/满口',
  sz: '失重',
  tm: '包装涂抹',
}

const toast = useGlobalToast()
const showSearch = ref(false)
const showStatusPicker = ref(false)
const showSearchDatePicker = ref(false)
const btnLoading = ref(false)
const total = ref(0)
const dataArray = reactive<QcMaterialTesting[]>([])
const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  type: '',
  code: '',
  orderCode: '',
  labCode: '',
  status: '',
  searchDate: '' as string | number,
})

const mapDictOptions = (dictType: string): Options[] => {
  const list = getDictOptions(dictType) as { dictValue: string, dictLabel: string }[] | undefined
  if (!list?.length)
    return []
  return list.map(item => ({
    value: item.dictValue,
    label: item.dictLabel,
  }))
}

const statusOptions: Options[] = mapDictOptions('process_status')

const searchDateText = computed(() => formatDateParam(queryParams.searchDate))

const canEdit = (row: QcMaterialTesting) => ['0', '3'].includes(String(row.status || ''))

const handleEdit = (row: QcMaterialTesting) => {
  if (!row.id) {
    toast.warning('记录ID缺失')
    return
  }
  if (!canEdit(row)) {
    toast.warning('当前状态不可编辑')
    return
  }
  navTo(`/pagesQc/testing/record?id=${row.id}`)
}

const getList = async () => {
  btnLoading.value = true
  try {
    const params: Record<string, unknown> = {
      pageNum: queryParams.pageNum,
      pageSize: queryParams.pageSize,
      type: queryParams.type,
      code: queryParams.code,
      orderCode: queryParams.orderCode,
      labCode: queryParams.labCode,
      status: queryParams.status,
    }
    if (searchDateText.value)
      params['params[searchDate]'] = searchDateText.value

    const listRes = await http.get('/qc/materialTesting/list', params) as TableData<QcMaterialTesting>
    dataArray.length = 0
    dataArray.push(...(listRes?.rows || []))
    total.value = listRes?.total || 0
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
  queryParams.code = ''
  queryParams.orderCode = ''
  queryParams.labCode = ''
  queryParams.status = ''
  queryParams.searchDate = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

onLoad(async (options) => {
  queryParams.type = options?.type || ''
  uni.setNavigationBarTitle({
    title: TYPE_TITLE_MAP[queryParams.type] || '测试列表',
  })
  uni.$on('refreshQcMaterialTesting', getList)
  await getList()
})

onUnload(() => {
  uni.$off('refreshQcMaterialTesting')
})

onPullDownRefresh(async () => {
  await getList()
  uni.stopPullDownRefresh()
})
</script>

<template>
  <view class="page-material-testing">
    <wd-select-picker
      v-model="queryParams.status"
      v-model:visible="showStatusPicker"
      type="radio"
      :columns="statusOptions"
    />
    <wd-datetime-picker
      v-model="queryParams.searchDate"
      v-model:visible="showSearchDatePicker"
      type="date"
    />

    <view class="toolbar">
      <wd-button size="small" plain @click="showSearch = !showSearch">
        {{ showSearch ? '收起筛选' : '展开筛选' }}
      </wd-button>
      <wd-button size="small" :loading="btnLoading" @click="handleQuery">
        刷新
      </wd-button>
    </view>

    <wd-form v-if="showSearch" :model="queryParams" :title-width="120">
      <wd-form-item title="测试编号">
        <wd-input v-model="queryParams.code" clearable />
      </wd-form-item>
      <wd-form-item title="三级订单">
        <wd-input v-model="queryParams.orderCode" clearable />
      </wd-form-item>
      <wd-form-item title="实验室编码">
        <wd-input v-model="queryParams.labCode" clearable />
      </wd-form-item>
      <wd-form-item
        title="审核状态"
        is-link
        :value="getOptionsLabel(statusOptions, queryParams.status)"
        @click="showStatusPicker = true"
      />
      <wd-form-item
        title="下次测试日期大于"
        is-link
        :value="searchDateText"
        @click="showSearchDatePicker = true"
      />
      <view class="filter-actions">
        <wd-button size="small" @click="resetQuery">
          重置
        </wd-button>
        <wd-button size="small" @click="handleQuery">
          查询
        </wd-button>
      </view>
    </wd-form>

    <AppTable :data="dataArray">
      <wd-table-column prop="type" label="测试类型" align="center" :width="140">
        <template #value="{ row }">
          {{ getDictLabel('qc_material_test_type', row.type) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="code" label="测试编号" align="center" :width="180" />
      <wd-table-column prop="projectNo" label="项目编号" align="center" :width="140" />
      <wd-table-column prop="orderCode" label="三级订单" align="center" :width="160" />
      <wd-table-column prop="labCode" label="实验室编码" align="center" :width="160" />
      <wd-table-column prop="productName" label="产品名称" :width="220" />
      <wd-table-column prop="standardType" label="标准类型" align="center" :width="120">
        <template #value="{ row }">
          {{ getDictLabel('qc_standard_type', row.standardType) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="startDate" label="开始日期" align="center" :width="120" />
      <wd-table-column prop="endDate" label="结束日期" align="center" :width="120" />
      <wd-table-column prop="nextDate" label="下次测试日期" align="center" :width="130" />
      <wd-table-column prop="createTime" label="报告日期" align="center" :width="120" />
      <wd-table-column prop="createBy" label="报告人" align="center" :width="100" />
      <wd-table-column prop="conclusion" label="结论" align="center" :width="100">
        <template #value="{ row }">
          {{ getDictLabel('qc_material_test_result', row.conclusion) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="status" label="审核状态" align="center" :width="100">
        <template #value="{ row }">
          {{ getDictLabel('process_status', row.status)}}
        </template>
      </wd-table-column>
      <wd-table-column prop="fqUser" label="发起人" align="center" :width="100" />
      <wd-table-column prop="fqTime" label="发起时间" align="center" :width="160" />
      <wd-table-column prop="shUser" label="审核人" align="center" :width="100" />
      <wd-table-column prop="shTime" label="审核时间" align="center" :width="160" />
      <wd-table-column prop="rejectReason" label="驳回原因" :width="140" />
      <AppTableActionsColumn :width="80">
        <template #default="{ row }">
          <view v-if="canEdit(row)" @click="handleEdit(row)">
            <wd-icon name="edit" color="var(--wot-text-secondary)" />
          </view>
        </template>
      </AppTableActionsColumn>
    </AppTable>

    <wd-pagination
      v-model="queryParams.pageNum"
      :total="total"
      @change="pageChange"
    />
  </view>
</template>

<style scoped lang="scss">
.page-material-testing {
  padding: 12px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.filter-actions {
  display: flex;
  gap: 8px;
  padding: 8px 0 12px;
}
</style>
