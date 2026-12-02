<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { TableData } from '@/types/common/tableData'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import http from '@/utils/request'
import { formatDateParam } from '@/utils/tools'

import {
  getMesLotDayLineJsonStatus,
  MES_LOT_DAY_LINE_JSON_STATUS,
} from '@/utils/mesLotDayLineJson'

interface BcpBasicItem {
  lotCode?: string
  itemCode?: string
}

definePage({
  name: 'mesLotDayList',
  style: {
    navigationBarTitleText: '生产排班列表',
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
  factory: '',
  productNo: '',
  status: '',
})
const dataArray = ref<MesLotDayLine[]>([])
const total = ref(0)
const showWorkDatePicker = ref(false)
const showSailingsPicker = ref(false)
const showStatusPicker = ref(false)
const showFactoryPicker = ref(false)
const factoryOptions: Options[] = [
  { value: 'COMPANY_YN', label: '宜侬' },
  { value: 'COMPANY_YC', label: '瀛彩' },
]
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
  { label: '待提交', value: '0' },
  { label: '待审核', value: '1' },
  { label: '已通过', value: '2' },
  { label: '已驳回', value: '3' },
])

const getJsonStatus = (value?: string) => getMesLotDayLineJsonStatus(value)
const renderJsonIcon = (value?: string) => {
  const status = getJsonStatus(value)
  if (status === MES_LOT_DAY_LINE_JSON_STATUS.PASS)
    return 'pass'
  if (status === MES_LOT_DAY_LINE_JSON_STATUS.REJECT)
    return 'reject'
  if (status === MES_LOT_DAY_LINE_JSON_STATUS.PENDING)
    return 'pending'
  return 'hidden'
}
const canShowQcJsonCell = (value?: string) => renderJsonIcon(value) !== 'hidden'

const formatWorkDate = (value?: string) => {
  if (!value)
    return '-'
  return formatDateParam(value) || value
}

const copyRowBasicInfo = async (row: MesLotDayLine) => {
  const text = [
    `生产批：${row.lotNo || '-'}`,
    `物料批：${row.lotCode || '-'}`,
    `日期：${formatWorkDate(row.workDate)}`,
    `班次：${getOptionsLabel(sailingsOptions, row.sailings) || '-'}`,
    `线号：${row.lineNo || '-'}`,
    `工厂：${getOptionsLabel(factoryOptions, row.factory) || '-'}`,
    `品号：${row.productNo || '-'}`,
    `品名：${row.productName || '-'}`,
  ].join('\n')
  try {
    await uni.setClipboardData({ data: text })
    toast.success('已复制')
  }
  catch {
    toast.error('复制失败')
  }
}

const formatBcpArrayText = (value?: string) => {
  if (!value)
    return ''
  try {
    const list = JSON.parse(value) as BcpBasicItem[]
    if (!Array.isArray(list) || !list.length)
      return ''
    return list
      .map((item) => {
        const itemCode = item.itemCode || ''
        const lotCode = item.lotCode || ''
        if (itemCode && lotCode)
          return `${itemCode}(${lotCode})`
        return itemCode || lotCode || ''
      })
      .filter(Boolean)
      .join('\n')
  }
  catch {
    return ''
  }
}
const hasBcpArray = (value?: string, opNo?: string) => opNo === 'BZ' || !!formatBcpArrayText(value)
const navigateTo = (row: MesLotDayLine, type: string) => {
  const jsonField = type === 'open' ? row.openJson : type === 'first' ? row.firstJson : row.closeJson
  if (!canShowQcJsonCell(jsonField))
    return
  const pendingAudit = getJsonStatus(jsonField) === MES_LOT_DAY_LINE_JSON_STATUS.PENDING
  uni.navigateTo({
    url: '/pagesQc/mesLot/day/df',
    success: (res) => {
      const params = {
        id: row.id,
        type,
        auditFlag: false,
      }
      if (hasRole('app:production:qc') && type !== 'rev' && pendingAudit) {
        params.auditFlag = true
      }
      res.eventChannel.emit('init', params)
    },
  })
}
const navigateToInspection = (row: MesLotDayLine) => {
  uni.navigateTo({
    url: '/pagesQc/mesLot/inspection/index',
    success: (res) => {
      res.eventChannel.emit('init', row.id)
    },
  })
}
const workDateText = computed(() => formatDateParam(queryParams.workDate))
const getList = async () => {
  btnLoading.value = true
  try {
    const params = {
      ...queryParams,
      workDate: workDateText.value,
      auditType: currentType.value,
      jsonStatus: queryParams.status,
    }
    const [listRes, countRes] = await Promise.all([
      http.get('/production/mesLotDayLine/list', params) as Promise<TableData<MesLotDayLine>>,
      http.get('/production/mesLotDayLine/auditTypeCount', params) as Promise<ApiResult<Record<string, number>>>,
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
  queryParams.factory = ''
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
    v-model="queryParams.factory"
    v-model:visible="showFactoryPicker"
    type="radio"
    :columns="factoryOptions"
  />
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
      <wd-form-item
        title="工厂"
        :value="getOptionsLabel(factoryOptions, queryParams.factory)"
        is-link
        prop="factory"
        @click="showFactoryPicker = true"
      />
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
    </view>
    <view class="search-form__actions">
      <view class="search-form__actions-left">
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

  <wd-table :data="dataArray">
    <wd-table-column prop="lotNo" label="生产批" fixed align="center" :width="160">
      <template #value="{ row }">
        <text class="copyable-cell" @click.stop="copyRowBasicInfo(row)">
          {{ row.lotNo || '-' }}
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="lotCode" label="物料批" align="center" :width="160" />
    <wd-table-column prop="workDate" label="日期" align="center" :width="140" />
    <wd-table-column prop="sailings" label="班次" align="center" width="120px">
      <template #value="{ row: item }">
        {{ getOptionsLabel(sailingsOptions, item.sailings) || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="lineNo" label="线号" align="center" :width="120" />
    <wd-table-column prop="factory" label="工厂" align="center" :width="120">
      <template #value="{ row: item }">
        {{ getOptionsLabel(factoryOptions, item.factory) || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="productNo" label="品号" align="center" :width="120" />
    <wd-table-column prop="productName" label="品名" align="center" :width="320" />
    <wd-table-column prop="opNo" label="作业站" align="center" :width="80" />
    <wd-table-column prop="bcpArray" label="半成品物料批" align="center" :width="200">
      <template #value="{ row }">
        <view class="bcp-array-cell">
          <text>{{ formatBcpArrayText(row.bcpArray) || '-' }}</text>
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="openJson" label="开线" align="center" :width="80">
      <template #value="{ row }">
        <view v-if="canShowQcJsonCell(row.openJson)" @click="navigateTo(row, 'open')">
          <wd-icon v-if="renderJsonIcon(row.openJson) === 'pass'" name="check" color="var(--wot-success-main)" />
          <wd-icon v-else-if="renderJsonIcon(row.openJson) === 'reject'" name="close" color="var(--wot-danger-main)" />
          <wd-icon v-else-if="renderJsonIcon(row.openJson) === 'pending'" name="stamp" color="var(--wot-warning-main)" />
        </view>
        <text v-else>-</text>
      </template>
    </wd-table-column>
    <wd-table-column prop="firstJson" label="首件" align="center" :width="80">
      <template #value="{ row }">
        <view v-if="canShowQcJsonCell(row.firstJson)" @click="navigateTo(row, 'first')">
          <wd-icon v-if="renderJsonIcon(row.firstJson) === 'pass'" name="check" color="var(--wot-success-main)" />
          <wd-icon v-else-if="renderJsonIcon(row.firstJson) === 'reject'" name="close" color="var(--wot-danger-main)" />
          <wd-icon v-else-if="renderJsonIcon(row.firstJson) === 'pending'" name="stamp" color="var(--wot-warning-main)" />
        </view>
        <text v-else>-</text>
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
        <view v-if="['101', '102'].includes(row.mb005) && row.opNo && hasBcpArray(row.bcpArray, row.opNo)">
          <wd-button
            v-if="row.status === '1'"
            size="mini"
            variant="text"
            :loading="btnLoading"
            @click="cancelAudit(row)"
          >
            <text class="ali-icon ali-chexiao" />
          </wd-button>
          
        </view>
        <wd-icon  name="edit" color="var(--wot-text-secondary)" @click="navigateToInspection(row)" />
      </template>
    </wd-table-column>
    <wd-table-column prop="closeJson" label="清线" align="center" :width="80">
      <template #value="{ row }">
        <view v-if="canShowQcJsonCell(row.closeJson)" @click="navigateTo(row, 'close')">
          <wd-icon v-if="renderJsonIcon(row.closeJson) === 'pass'" name="check" color="var(--wot-success-main)" />
          <wd-icon v-else-if="renderJsonIcon(row.closeJson) === 'reject'" name="close" color="var(--wot-danger-main)" />
          <wd-icon v-else-if="renderJsonIcon(row.closeJson) === 'pending'" name="stamp" color="var(--wot-warning-main)" />
        </view>
        <text v-else>-</text>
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

.bcp-array-cell {
  white-space: pre-line;
  line-height: 1.6;
  font-size: 24rpx;
  word-break: break-all;
}

.copyable-cell {
  color: var(--wot-theme-color, #4d80f0);
}
</style>
