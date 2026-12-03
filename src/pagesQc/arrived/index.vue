<script setup lang="ts">
import type { Options } from '@/types/common/options'
import type { TableData } from '@/types/common/tableData'
import type { QcArrived } from '@/types/qc/arrived'
import { onLoad, onPullDownRefresh, onUnload } from '@dcloudio/uni-app'
import { useSamplePrint } from '@/composables/qc/useSamplePrint'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import { ensureBluetoothScanReady } from '@/utils/bluetoothScan'
import http from '@/utils/request'
import { scanCode } from '@/utils/scanCode'
import { getOptionsLabel, hasPerms, navTo } from '@/utils/tools'

definePage({
  name: 'qcArrivedList',
  style: {
    navigationBarTitleText: '到货取样',
    enablePullDownRefresh: true,
  },
})

const toast = useGlobalToast()
const { isLandscape } = useIsLandscape()
const { ensurePrinterConnected } = useSamplePrint()

const showSearch = ref(false)
const showMb005Picker = ref(false)
const btnLoading = ref(false)
const total = ref(0)
const dataArray = reactive<QcArrived[]>([])
const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  id: '' as string | number,
  docNo: '',
  itemName: '',
  itemCode: '',
  lotCode: '',
  mb005: '',
})
const mb005Options: Options[] = [
  { label: '生产辅料', value: '109' },
  { label: '预制原料', value: '108' },
  { label: '预制包材', value: '107' },
  { label: '原料', value: '105' },
  { label: '包材', value: '104' },
  { label: '半成品', value: '103' },
  { label: '裸装品', value: '102' },
  { label: '成品', value: '101' },
]

const getList = async () => {
  btnLoading.value = true
  try {
    const body = { ...queryParams }
    if (!body.id) {
      delete (body as { id?: string | number }).id
    }
    const listRes = await http.post('/qc/arrived/list', body) as TableData<QcArrived>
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
  queryParams.docNo = ''
  queryParams.itemCode = ''
  queryParams.itemName = ''
  queryParams.lotCode = ''
  queryParams.mb005 = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const toItem = async (item: QcArrived) => {
  navTo(`/pagesQc/arrived/save?id=${item.id}`)
  const connected = await ensurePrinterConnected()
  if (!connected) {
    toast.error('打印机未连接')
  }
}

const scanQrCode = async () => {
  const connected = await ensurePrinterConnected()
  if (!connected) {
    toast.error('打印机未连接')
    return
  }
  try {
    const res = await scanCode({
      scanType: ['barCode', 'qrCode'],
    })
    const raw = String(res.result || '').trim()
    if (!raw)
      return
    const arr = raw.split('#')
    navTo(`/pagesQc/arrived/save?itemCode=${arr[0]}&lotCode=${arr[1]}`)
  }
  catch (error: unknown) {
    const errMsg = (error as { errMsg?: string })?.errMsg || ''
    if (errMsg.includes('cancel'))
      return
    toast.error('扫码失败')
  }
}

const formatIneffectiveDate = (value?: string) => {
  if (!value) {
    return '-'
  }
  return value > '2100-01-01 00:00:00' ? '永久' : value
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

onLoad(async () => {
  uni.$on('refreshQcArrived', getList)
  await ensureBluetoothScanReady()
  await getList()
})

onUnload(() => {
  uni.$off('refreshQcArrived')
})

onPullDownRefresh(async () => {
  await getList()
  uni.stopPullDownRefresh()
})
</script>

<template>
  <view class="page-qc-arrived">
    <view class="toolbar">
      <wd-button size="small" plain @click="showSearch = !showSearch">
        {{ showSearch ? '收起筛选' : '展开筛选' }}
      </wd-button>
      <wd-button size="small" plain @click="openBluetooth">
        蓝牙
      </wd-button>
      <wd-button size="small" plain @click="scanQrCode">
        扫码
      </wd-button>
      <wd-button v-if="hasPerms('qc:arrived:add')" size="small" plain @click="navTo('/pagesQc/arrived/save')">
        新增
      </wd-button>
      <wd-button size="small" :loading="btnLoading" @click="handleQuery">
        刷新
      </wd-button>
    </view>

    <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="100">
      <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
        <wd-form-item
          title="物料类型"
          :value="getOptionsLabel(mb005Options, queryParams.mb005)"
          is-link
          @click="showMb005Picker = true"
        />
        <wd-form-item title="品号">
          <wd-input v-model="queryParams.itemCode" />
        </wd-form-item>
        <wd-form-item title="品名">
          <wd-input v-model="queryParams.itemName" />
        </wd-form-item>
        <wd-form-item title="到货编号">
          <wd-input v-model="queryParams.id" type="number" />
        </wd-form-item>
        <wd-form-item title="批次">
          <wd-input v-model="queryParams.lotCode" />
        </wd-form-item>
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

    <AppTable :data="dataArray">
      <wd-table-column prop="id" label="到货编号" align="center" :width="100" />
      <wd-table-column prop="lotCode" label="批号" align="center" :width="180" />
      <wd-table-column prop="itemCode" label="品号" align="center" :width="120" />
      <wd-table-column prop="itemName" label="品名" :width="320" />
      <wd-table-column prop="workDate" label="日期" align="center" :width="120" />
      <wd-table-column prop="spec" label="规格" :width="120" />
      <wd-table-column prop="nums" label="数量" align="center" :width="80" />
      <wd-table-column prop="ineffectiveDate" label="有效期" align="center" :width="120">
        <template #value="{ row }">
          {{ formatIneffectiveDate(row.ineffectiveDate) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="factory" label="工厂" align="center" :width="80">
        <template #value="{ row }">
          <text v-if="row.factory === '0'">
            宜侬
          </text>
          <text v-else-if="row.factory === '1'">
            瀛彩
          </text>
          <text v-else>
            -
          </text>
        </template>
      </wd-table-column>
      <wd-table-column prop="docName" label="单据名称" :width="120" />
      <wd-table-column prop="docNo" label="来源单号" :width="140" />
      <wd-table-column prop="lotNo" label="mes批" :width="200" />
      <wd-table-column prop="orderNo" label="关联订单" :width="200" />
      <AppTableActionsColumn>
        <template #default="{ row }">
          <view @click="toItem(row)">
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

    <wd-select-picker
      v-model="queryParams.mb005"
      v-model:visible="showMb005Picker"
      type="radio"
      :columns="mb005Options"
    />
  </view>
</template>

<style scoped lang="scss">
.page-qc-arrived {
  padding: 12px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
</style>
