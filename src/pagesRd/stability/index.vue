<script setup lang="ts">
import type { Options } from '@/types/common/options'
import type { TableData } from '@/types/common/tableData'
import type { Stability } from '@/types/rd/stability'
import { onLoad, onPullDownRefresh, onUnload } from '@dcloudio/uni-app'
import { useStabilityPrint } from '@/composables/rd/useStabilityPrint'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { ensureBluetoothScanReady } from '@/utils/bluetoothScan'
import { parseStabilityScanPayload } from '@/utils/rd/stabilityRecord'
import http from '@/utils/request'
import { navTo } from '@/utils/tools'

definePage({
  name: 'rdStabilityList',
  style: {
    navigationBarTitleText: '配方稳定性',
    enablePullDownRefresh: true,
  },
})

const toast = useGlobalToast()
const { printStabilityLabel } = useStabilityPrint()
const showSearch = ref(false)
const showFactoryPicker = ref(false)
const btnLoading = ref(false)
const total = ref(0)
const dataArray = reactive<Stability[]>([])
const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  id: '' as string | number,
  customerName: '' as string | number,
  stabilityCode: '',
  labNo: '',
  productName: '',
  batchNo: '',
  erpNo: '',
  formulaCode: '',
})

const factoryOptions: Options[] = [
  { label: '宜侬', value: 0 },
  { label: '瀛彩', value: 1 },
]
const pfTypeOptions: Options[] = [
  { label: '乳化(W/O)', value: 0 },
  { label: '乳化(O/W)', value: 1 },
  { label: '洗面奶', value: 2 },
  { label: '卸妆水', value: 3 },
  { label: '爽肤水', value: 4 },
  { label: '单片贴膜类', value: 5 },
  { label: '抽取湿巾类', value: 6 },
  { label: '抽取湿巾类', value: 7 },
  { label: '洗发水', value: 8 },
  { label: '浴浴露', value: 9 },
  { label: '泥膜', value: 10 },
  { label: '磨砂膏', value: 11 },
  { label: '精华液', value: 12 },
  { label: '冻干产品', value: 13 },
  { label: '多相分层', value: 14 },
  { label: '油膏类', value: 15 },
  { label: '气雾剂类', value: 16 },
  { label: '其它', value: 17 },
]
const ypFromOptions: Options[] = [
  { label: '实验室', value: 0 },
  { label: '中试', value: 1 },
  { label: '生产', value: 2 },
  { label: '生技复样', value: 3 },
]
const stabilityStatusOptions: Options[] = [
  { label: '进行中', value: 0 },
  { label: '已完成', value: 1 },
]
const standardTypeOptions: Options[] = [
  { label: '企业标准', value: '0' },
  { label: '客户标准', value: '1' },
]
const conclusionOptions: Options[] = [
  { label: '通过', value: '1' },
  { label: '不通过', value: '2' },
  { label: '让步接收', value: '3' },
]

const optionLabel = (options: Options[], value?: string | number | null) => {
  if (value === undefined || value === null || value === '')
    return '-'
  const item = options.find(i => String(i.value) === String(value))
  return item?.label || String(value)
}

const formatDate = (value?: string) => {
  if (!value)
    return '-'
  return String(value).slice(0, 10)
}

const getList = async () => {
  btnLoading.value = true
  try {
    const params = { ...queryParams } as Record<string, unknown>
    if (params.customerName === '')
      delete params.customerName
    if (params.id === '' || params.id === null || params.id === undefined)
      delete params.id
    else
      params.id = Number(params.id)
    const listRes = await http.get('/rd/stability/listByDept', params) as TableData<Stability>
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
  queryParams.id = ''
  queryParams.customerName = ''
  queryParams.stabilityCode = ''
  queryParams.labNo = ''
  queryParams.productName = ''
  queryParams.batchNo = ''
  queryParams.erpNo = ''
  queryParams.formulaCode = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const handleRecords = (row: Stability) => {
  if (!row.id) {
    toast.warning('记录ID缺失')
    return
  }
  navTo(`/pagesRd/stability/record?id=${row.id}`)
}

const openBluetooth = async () => {
  // #ifdef APP-PLUS
  if (!uni.$enowPrinter?.searchBluetoothDevices) {
    toast.error('当前安装包未包含精臣打印插件')
    return
  }
  const ready = await ensureBluetoothScanReady()
  if (!ready)
    return
  navTo('/pages/common/bluetooth')
  // #endif

  // #ifndef APP-PLUS
  toast.warning('蓝牙打印仅支持 App 端')
  // #endif
}

const handlePrint = async (row: Stability) => {
  await printStabilityLabel(row)
}

const previewQrCode = (url?: string) => {
  if (!url)
    return
  uni.previewImage({
    urls: [url],
    current: url,
  })
}

const handleScan = async () => {
  try {
    const res = await uni.scanCode({
      scanType: ['qrCode', 'barCode'],
    })
    const raw = (res?.result || '').trim()
    if (!raw) {
      toast.error('未识别到二维码内容')
      return
    }
    const parsed = parseStabilityScanPayload(raw)
    if (!parsed) {
      toast.error('二维码格式不正确')
      return
    }
    navTo(`/pagesRd/stability/record?id=${parsed.id}`)
  }
  catch (error: unknown) {
    const errMsg = (error as { errMsg?: string })?.errMsg || ''
    if (errMsg.includes('cancel'))
      return
    toast.error('扫码失败')
  }
}

onLoad(async () => {
  uni.$on('refreshRdStability', getList)
  await getList()
})

onUnload(() => {
  uni.$off('refreshRdStability')
})

onPullDownRefresh(async () => {
  await getList()
  uni.stopPullDownRefresh()
})
</script>

<template>
  <view class="page-rd-stability">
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

    <wd-form v-if="showSearch" :model="queryParams" :title-width="100">
      <wd-form-item title="编号">
        <wd-input v-model="queryParams.id" type="number" clearable />
      </wd-form-item>
      <wd-form-item
        title="工厂"
        :value="optionLabel(factoryOptions, queryParams.customerName)"
        is-link
        @click="showFactoryPicker = true"
      />
      <wd-form-item title="稳定性编码">
        <wd-input v-model="queryParams.stabilityCode" clearable />
      </wd-form-item>
      <wd-form-item title="实验室编码">
        <wd-input v-model="queryParams.labNo" clearable />
      </wd-form-item>
      <wd-form-item title="产品名称">
        <wd-input v-model="queryParams.productName" clearable />
      </wd-form-item>
      <wd-form-item title="批号">
        <wd-input v-model="queryParams.batchNo" clearable />
      </wd-form-item>
      <wd-form-item title="关联配方">
        <wd-input v-model="queryParams.formulaCode" clearable />
      </wd-form-item>
      <wd-form-item title="erp编码">
        <wd-input v-model="queryParams.erpNo" clearable />
      </wd-form-item>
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
      <wd-table-column prop="id" label="编号" align="center" :width="80" />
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
      <wd-table-column prop="customerName" label="工厂" align="center" :width="80">
        <template #value="{ row }">
          {{ optionLabel(factoryOptions, row.customerName) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="projectNo" label="项目编号" align="center" :width="120" />
      <wd-table-column prop="labNo" label="实验室编码" align="center" :width="240" />
      <wd-table-column prop="productName" label="产品名称" :width="360" />
      <wd-table-column prop="formulaCode" label="关联配方" align="center" :width="120" />
      <wd-table-column prop="standardType" label="标准类型" align="center" :width="100">
        <template #value="{ row }">
          {{ optionLabel(standardTypeOptions, row.standardType) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="pfType" label="配方类型" align="center" :width="120">
        <template #value="{ row }">
          {{ optionLabel(pfTypeOptions, row.pfType) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="stabilityNo" label="组号" align="center" :width="80" />
      <wd-table-column prop="submitOrNote" label="是否递交实物测试" align="center" :width="150">
        <template #value="{ row }">
          <text v-if="row.submitOrNote === 0" class="text-yes">
            是
          </text>
          <text v-else-if="row.submitOrNote === 1" class="text-no">
            否
          </text>
          <text v-else>
            -
          </text>
        </template>
      </wd-table-column>
      <wd-table-column prop="similarFormula" label="相似配方" :width="150" />
      <wd-table-column prop="stabilityCodeFrom" label="相似配方稳定性编码" align="center" :width="160" />
      <wd-table-column prop="erpNo" label="erp编码" align="center" :width="150" />
      <wd-table-column prop="appearance" label="T0外观" :width="120" />
      <wd-table-column prop="color" label="T0颜色" :width="120" />
      <wd-table-column prop="smell" label="T0气味" :width="120" />
      <wd-table-column prop="ph" label="PH" align="center" :width="80" />
      <wd-table-column prop="viscosityHardness" label="黏度/硬度" :width="120" />
      <wd-table-column prop="centrifugation" label="离心" :width="120" />
      <wd-table-column prop="remark" label="需重点关注事项" :width="150" />
      <wd-table-column prop="stabilityCode" label="稳定性编码" align="center" :width="150" />
      <wd-table-column prop="ypFrom" label="样品来源" align="center" :width="100">
        <template #value="{ row }">
          {{ optionLabel(ypFromOptions, row.ypFrom) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="batchNo" label="批号" align="center" :width="100" />
      <wd-table-column prop="ypTime" label="样品配制时间" align="center" :width="120">
        <template #value="{ row }">
          {{ formatDate(row.ypTime) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="stabilityStatus" label="稳定性测试状态" align="center" :width="140">
        <template #value="{ row }">
          {{ optionLabel(stabilityStatusOptions, row.stabilityStatus) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="songyangren" label="送样人" align="center" :width="100" />
      <wd-table-column prop="jyUser" label="检验员" align="center" :width="100" />
      <wd-table-column prop="startTime" label="开始时间" align="center" :width="120">
        <template #value="{ row }">
          {{ formatDate(row.startTime) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="endTime" label="结束时间" align="center" :width="120">
        <template #value="{ row }">
          {{ formatDate(row.endTime) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="conclusion" label="结论" align="center" :width="120">
        <template #value="{ row }">
          {{ optionLabel(conclusionOptions, row.conclusion) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="createdTime" label="创建时间" align="center" :width="120">
        <template #value="{ row }">
          {{ formatDate(row.createdTime) }}
        </template>
      </wd-table-column>
      <AppTableActionsColumn :width="120">
        <template #default="{ row }">
          <view class="row-actions">
            <view @click="handlePrint(row)">
              <wd-icon name="printer" color="var(--wot-text-secondary)" />
            </view>
            <view v-if="row.recordArray" @click="handleRecords(row)">
              <wd-icon name="ordered-list" color="var(--wot-text-secondary)" />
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

    <wd-select-picker
      v-model="queryParams.customerName"
      v-model:visible="showFactoryPicker"
      type="radio"
      :columns="factoryOptions"
    />
  </view>
</template>

<style scoped lang="scss">
.page-rd-stability {
  padding: 12px;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.scan-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
}

.filter-actions {
  display: flex;
  gap: 8px;
  padding: 8px 0 12px;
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

.text-yes {
  color: #1ab394;
}

.text-no {
  color: #004d8c;
}
</style>
