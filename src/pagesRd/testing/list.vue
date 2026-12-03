<script setup lang="ts">
import type { Options } from '@/types/common/options'
import type { TableData } from '@/types/common/tableData'
import type { QcMaterialTesting } from '@/types/qc/materialTesting'
import { onLoad, onPullDownRefresh, onShow, onUnload } from '@dcloudio/uni-app'
import { computed, reactive, ref } from 'vue'
import { useMaterialTestingPrint } from '@/composables/qc/useMaterialTestingPrint'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import { ensureBluetoothScanReady } from '@/utils/bluetoothScan'
import http, { forceHideLoading } from '@/utils/request'
import { scanCode } from '@/utils/scanCode'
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
const { isLandscape } = useIsLandscape()
const { printMaterialTestingLabel } = useMaterialTestingPrint()
const showSearch = ref(false)
const showStatusPicker = ref(false)
const showResourceTypePicker = ref(false)
const showSearchDatePicker = ref(false)
const showSearchEqualDatePicker = ref(false)
const btnLoading = ref(false)
const total = ref(0)
const isTodoMode = ref(false)
const dataArray = reactive<QcMaterialTesting[]>([])
const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  type: '',
  stage: '',
  code: '',
  orderCode: '',
  labCode: '',
  resourceType: '',
  status: '',
  searchDate: '' as string | number,
  searchEqualDate: '' as string | number,
  orderByColumn: '' as string,
  isAsc: '' as string,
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
const resourceTypeOptions: Options[] = [
  { value: '0', label: '项目三级订单' },
  { value: '1', label: '物料测试申请' },
]

const searchDateText = computed(() => formatDateParam(queryParams.searchDate))
const searchEqualDateText = computed(() => formatDateParam(queryParams.searchEqualDate))

const getTodayPickerValue = () => new Date(new Date().toDateString()).getTime()

const ensureDatePickerDefault = (field: 'searchDate' | 'searchEqualDate') => {
  if (queryParams[field] === '' || queryParams[field] == null)
    queryParams[field] = getTodayPickerValue()
}

const openSearchDatePicker = () => {
  ensureDatePickerDefault('searchDate')
  showSearchDatePicker.value = true
}

const openSearchEqualDatePicker = () => {
  ensureDatePickerDefault('searchEqualDate')
  showSearchEqualDatePicker.value = true
}

const resourceTypeLabel = (resourceType?: string) => {
  if (resourceType === '0')
    return '项目三级订单'
  if (resourceType === '1')
    return '物料测试申请'
  return resourceType || '-'
}

const formDocText = (row: QcMaterialTesting) => {
  return String(row.orderCode || row.formId || '-')
}

const formatReportDate = (value?: string) => {
  if (!value)
    return '-'
  return String(value).slice(0, 10)
}

const canEdit = (row: QcMaterialTesting) => ['0', '3'].includes(String(row.status || ''))

const previewQrCode = (url?: string) => {
  if (!url)
    return
  uni.previewImage({
    urls: [url],
    current: url,
  })
}

const handleEdit = (row: QcMaterialTesting) => {
  if (!row.id) {
    toast.warning('记录ID缺失')
    return
  }
  if (!canEdit(row)) {
    toast.warning('当前状态不可编辑')
    return
  }
  navTo(`/pagesRd/testing/record?id=${row.id}`)
}

const handleDelete = async (row: QcMaterialTesting) => {
  if (!row.id) {
    toast.warning('记录ID缺失')
    return
  }
  try {
    const { confirm } = await uni.showModal({
      title: '提示',
      content: `确认删除测试编号为「${row.code || row.id}」的数据吗？`,
    })
    if (!confirm)
      return
    const res = await http.delete<{ code?: number, msg?: string }>(`/qc/materialTesting/${row.id}`)
    if (res?.code === 200) {
      toast.success('删除成功')
      await getList()
      return
    }
    toast.error(res?.msg || '删除失败')
  }
  catch {
    // 请求层已提示
  }
}

const openBluetooth = async () => {
  // #ifdef APP-PLUS
  if (!uni.$enowPrinter?.searchBluetoothDevices) {
    toast.error('当前安装包未包含精臣打印插件')
    return
  }
  const ready = await ensureBluetoothScanReady()
  if (!ready) {
    return
  }
  navTo('/pages/common/bluetooth')
  // #endif

  // #ifndef APP-PLUS
  toast.warning('蓝牙打印仅支持 App 端')
  // #endif
}

const handlePrint = async (row: QcMaterialTesting) => {
  await printMaterialTestingLabel(row)
}

const parseScanId = (raw: string): number | null => {
  const text = raw.trim()
  if (!text)
    return null

  try {
    const parsed = JSON.parse(text) as { id?: number | string }
    const id = Number(parsed.id)
    return Number.isFinite(id) && id > 0 ? id : null
  }
  catch {
    const id = Number(text)
    return Number.isFinite(id) && id > 0 ? id : null
  }
}

const handleScan = async () => {
  try {
    const res = await scanCode({
      scanType: ['qrCode', 'barCode'],
    })
    const id = parseScanId(res?.result || '')
    if (!id) {
      toast.error('二维码格式不正确')
      return
    }
    navTo(`/pagesRd/testing/record?id=${id}`)
  }
  catch (error: unknown) {
    const errMsg = (error as { errMsg?: string })?.errMsg || ''
    if (errMsg.includes('cancel'))
      return
    toast.error('扫码失败')
  }
}

const getList = async () => {
  btnLoading.value = true
  try {
    const params: Record<string, unknown> = {
      pageNum: queryParams.pageNum,
      pageSize: queryParams.pageSize,
    }
    if (queryParams.type)
      params.type = queryParams.type
    if (queryParams.stage)
      params.stage = queryParams.stage
    if (queryParams.code)
      params.code = queryParams.code
    if (queryParams.orderCode)
      params.orderCode = queryParams.orderCode
    if (queryParams.labCode)
      params.labCode = queryParams.labCode
    if (queryParams.resourceType)
      params.resourceType = queryParams.resourceType
    if (queryParams.status)
      params.status = queryParams.status
    if (searchDateText.value)
      params['params[searchDate]'] = searchDateText.value
    if (searchEqualDateText.value)
      params['params[searchEqualDate]'] = searchEqualDateText.value
    if (queryParams.orderByColumn && queryParams.isAsc) {
      params.orderByColumn = queryParams.orderByColumn
      params.isAsc = queryParams.isAsc
    }

    const listRes = await http.get('/qc/materialTesting/list', params, {
      skipLoading: true,
    }) as TableData<QcMaterialTesting>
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
  queryParams.resourceType = ''
  queryParams.status = ''
  queryParams.searchDate = ''
  queryParams.searchEqualDate = ''
  if (isTodoMode.value) {
    queryParams.stage = '0'
    queryParams.type = ''
    queryParams.orderByColumn = ''
    queryParams.isAsc = ''
  }
  else {
    queryParams.orderByColumn = ''
    queryParams.isAsc = ''
  }
  await handleQuery()
}

const handleSortMethod = async (column: { prop?: string, sortDirection?: 0 | 1 | -1 }) => {
  const direction = column?.sortDirection ?? 0
  if (column?.prop && direction === 1) {
    queryParams.orderByColumn = column.prop
    queryParams.isAsc = 'ascending'
  }
  else if (column?.prop && direction === -1) {
    queryParams.orderByColumn = column.prop
    queryParams.isAsc = 'descending'
  }
  else {
    queryParams.orderByColumn = ''
    queryParams.isAsc = ''
  }
  queryParams.pageNum = 1
  await getList()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

onLoad(async (options) => {
  isTodoMode.value = options?.mode === 'todo'
  if (isTodoMode.value) {
    queryParams.type = ''
    queryParams.stage = '0'
    queryParams.orderByColumn = ''
    queryParams.isAsc = ''
    uni.setNavigationBarTitle({ title: '测试待办' })
  }
  else {
    queryParams.type = options?.type || ''
    uni.setNavigationBarTitle({
      title: TYPE_TITLE_MAP[queryParams.type] || '测试列表',
    })
  }
  uni.$on('refreshQcMaterialTesting', getList)
  // 权限申请放到点「蓝牙」时再做，避免进页弹窗/遮罩与列表 loading 打架
  await getList()
})

onShow(() => {
  // 从蓝牙页返回时，搜索/连接中断可能导致全局 loading 遮罩残留，点击会完全无响应
  forceHideLoading()
  showStatusPicker.value = false
  showResourceTypePicker.value = false
  showSearchDatePicker.value = false
  showSearchEqualDatePicker.value = false
})

onUnload(() => {
  uni.$off('refreshQcMaterialTesting')
  forceHideLoading()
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
    <wd-select-picker
      v-model="queryParams.resourceType"
      v-model:visible="showResourceTypePicker"
      type="radio"
      :columns="resourceTypeOptions"
    />
    <wd-datetime-picker
      v-model="queryParams.searchDate"
      v-model:visible="showSearchDatePicker"
      type="date"
    />
    <wd-datetime-picker
      v-model="queryParams.searchEqualDate"
      v-model:visible="showSearchEqualDatePicker"
      type="date"
    />

    <view class="toolbar">
      <view class="toolbar-left">
        <wd-button size="small" plain @click="showSearch = !showSearch">
          {{ showSearch ? '收起筛选' : '展开筛选' }}
        </wd-button>
        <wd-button size="small" plain @click="openBluetooth">
          蓝牙
        </wd-button>
        <view class="scan-btn" @click="handleScan">
          <wd-icon name="scan" size="24px" color="var(--wot-color-theme, #4d80f0)" />
        </view>
      </view>
      <wd-button size="small" :loading="btnLoading" @click="handleQuery">
        刷新
      </wd-button>
    </view>

    <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="120">
      <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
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
          title="来源"
          is-link
          :value="getOptionsLabel(resourceTypeOptions, queryParams.resourceType)"
          @click="showResourceTypePicker = true"
        />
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
          @click="openSearchDatePicker"
        />
        <wd-form-item
          title="下次测试日期等于"
          is-link
          :value="searchEqualDateText"
          @click="openSearchEqualDatePicker"
        />
      </view>
      <view class="search-form__actions">
        <wd-button size="small" @click="resetQuery">
          重置
        </wd-button>
        <wd-button size="small" @click="handleQuery">
          查询
        </wd-button>
      </view>
    </wd-form>

    <AppTable :data="dataArray" @sort-method="handleSortMethod">
      <wd-table-column prop="type" label="测试类型" align="center" :width="140">
        <template #value="{ row }">
          {{ getDictLabel('qc_material_test_type', row.type) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="code" label="测试编号" align="center" :width="180" />
      <wd-table-column prop="resourceType" label="来源" align="center" :width="130">
        <template #value="{ row }">
          {{ resourceTypeLabel(row.resourceType) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="formId" label="关联单据" align="center" :width="180">
        <template #value="{ row }">
          {{ formDocText(row) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="labCode" label="实验室编码" align="center" :width="150" />
      <wd-table-column prop="productName" label="产品名称" :width="280">
        <template #value="{ row }">
          <view class="product-cell">
            <text>{{ row.productName || '-' }}</text>
            <text v-if="row.itemName" class="item-name-tag">
              {{ row.itemName }}
            </text>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="spec" label="规格" align="center" :width="120" />
      <wd-table-column prop="qrCode" label="二维码" align="center" :width="80">
        <template #value="{ row }">
          <image
            v-if="row.qrCode"
            class="qr-thumb"
            :src="row.qrCode"
            mode="aspectFit"
            @click.stop="previewQrCode(row.qrCode)"
          />
          <text v-else>
            -
          </text>
        </template>
      </wd-table-column>
      <wd-table-column prop="standardType" label="标准类型" align="center" :width="120">
        <template #value="{ row }">
          {{ getDictLabel('qc_standard_type', row.standardType) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="startDate" label="开始日期" align="center" :width="120" />
      <wd-table-column prop="endDate" label="结束日期" align="center" :width="120" />
      <wd-table-column prop="nextDate" label="下次测试日期" align="center" :width="150" sortable />
      <wd-table-column prop="createTime" label="报告日期" align="center" :width="120">
        <template #value="{ row }">
          {{ formatReportDate(row.createTime) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="createBy" label="报告人" align="center" :width="100" />
      <wd-table-column prop="conclusion" label="结论" align="center" :width="100">
        <template #value="{ row }">
          {{ getDictLabel('qc_material_test_result', row.conclusion) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="status" label="审核状态" align="center" :width="100">
        <template #value="{ row }">
          {{ getDictLabel('process_status', row.status) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="fqUser" label="发起人" align="center" :width="100" />
      <wd-table-column prop="fqTime" label="发起时间" align="center" :width="160" />
      <wd-table-column prop="shUser" label="审核人" align="center" :width="100" />
      <wd-table-column prop="shTime" label="审核时间" align="center" :width="160" />
      <wd-table-column prop="rejectReason" label="驳回原因" :width="140" />
      <AppTableActionsColumn :width="140">
        <template #default="{ row }">
          <view class="row-actions">
            <view @click="handlePrint(row)">
              <wd-icon name="printer" color="var(--wot-text-secondary)" />
            </view>
            <view v-if="canEdit(row)" @click="handleEdit(row)">
              <wd-icon name="edit" color="var(--wot-text-secondary)" />
            </view>
            <view @click="handleDelete(row)">
              <wd-icon name="delete" color="var(--wot-text-secondary)" />
            </view>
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
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.scan-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
}

.row-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.qr-thumb {
  width: 50px;
  height: 50px;
}

.product-cell {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.item-name-tag {
  padding: 0 6px;
  border: 1px solid #e6a23c;
  border-radius: 4px;
  color: #e6a23c;
  font-size: 12px;
  line-height: 18px;
}
</style>
