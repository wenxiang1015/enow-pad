<script setup lang="ts">
import type { SpanMethodParams } from '@wot-ui/ui/components/wd-table/types'
import type { Options } from '@/types/common/options'
import type { ItemStock } from '@/types/e10/itemStock'
import type { MesMaterialItem } from '@/types/production/mesMaterialItem'
import type { MesMaterialItemLog } from '@/types/production/mesMaterialItemLog'
import { onLoad, onPullDownRefresh } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { addMesMaterialItemIssueLog, listItemStock, listMesMaterialItem, listMesMaterialItemIssueLog, syncMesMaterialFromIssue } from '@/api/production/mesMaterial'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { getOptionsLabel } from '@/utils/tools'

definePage({
  name: 'e10IssueReceiptByItem',
  style: {
    navigationBarTitleText: '物料汇总',
    enablePullDownRefresh: true,
  },
})

interface IssueReceiptItemRow extends MesMaterialItem {
  itemRowSpan: number
}

const toast = useGlobalToast()
const btnLoading = ref(false)
const moNo = ref('')
const dataArray = ref<IssueReceiptItemRow[]>([])
const issueVisible = ref(false)
const issueSaving = ref(false)
const issueInput = ref('')
const issueRow = ref<IssueReceiptItemRow | null>(null)
const stockList = ref<ItemStock[]>([])
const issueLogs = ref<MesMaterialItemLog[]>([])
const stockLoading = ref(false)
const logLoading = ref(false)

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

const itemMergeProps = ['itemCode', 'itemName', 'mb005']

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

const formatNums = (value?: number | string) => {
  if (value === undefined || value === null || value === '')
    return '0'
  const num = Number(value)
  if (Number.isNaN(num))
    return String(value)
  return String(num)
}

/** 空日期和永久有效排到最后，其余按有效期从早到晚 */
const expirySortKey = (value?: string) => {
  if (!value)
    return '9999-12-31'
  if (value > '2100-01-01')
    return '9999-12-30'
  return value
}

const buildItemRows = (list: MesMaterialItem[]): IssueReceiptItemRow[] => {
  const grouped = new Map<string, MesMaterialItem[]>()
  for (const item of list) {
    const key = String(item.itemCode || '').trim() || '-'
    const arr = grouped.get(key) || []
    arr.push(item)
    grouped.set(key, arr)
  }

  const groups = Array.from(grouped.values()).map(items =>
    [...items].sort((a, b) => expirySortKey(a.ineffectiveDate).localeCompare(expirySortKey(b.ineffectiveDate))),
  )
  groups.sort((a, b) => expirySortKey(a[0]?.ineffectiveDate).localeCompare(expirySortKey(b[0]?.ineffectiveDate)))

  const rows: IssueReceiptItemRow[] = []
  for (const items of groups) {
    items.forEach((item, index) => {
      rows.push({
        ...item,
        itemRowSpan: index === 0 ? items.length : 0,
      })
    })
  }
  return rows
}

const handleSpan = ({ row, column }: SpanMethodParams) => {
  if (itemMergeProps.includes(column.prop)) {
    const rowspan = row.itemRowSpan ?? 1
    return {
      rowspan,
      colspan: rowspan > 0 ? 1 : 0,
    }
  }
  return {
    rowspan: 1,
    colspan: 1,
  }
}

const syncMaterial = async (workOrderNo: string) => {
  try {
    const res = await syncMesMaterialFromIssue(workOrderNo)
    if (res?.code !== 200)
      console.warn('[issueReceipt item] sync material', res?.msg)
  }
  catch (err) {
    console.error('[issueReceipt item] sync material failed', err)
  }
}

const getList = async () => {
  if (!moNo.value) {
    dataArray.value = []
    return
  }
  btnLoading.value = true
  try {
    await syncMaterial(moNo.value)
    const res = await listMesMaterialItem({ moNo: moNo.value })
    const list = res?.code === 200 ? (res.data ?? []) : []
    if (res?.code !== 200)
      toast.error(res?.msg || '发料明细加载失败')
    dataArray.value = buildItemRows(list)
  }
  finally {
    btnLoading.value = false
  }
}

const loadStock = async (itemCode?: string) => {
  stockList.value = []
  if (!itemCode) {
    return
  }
  stockLoading.value = true
  try {
    const res = await listItemStock(itemCode)
    stockList.value = res?.code === 200 ? (res.data ?? []) : []
    if (res?.code !== 200)
      toast.error(res?.msg || '库位加载失败')
  }
  finally {
    stockLoading.value = false
  }
}

const loadIssueLogs = async (materialItemId?: number) => {
  issueLogs.value = []
  if (!materialItemId) {
    return
  }
  logLoading.value = true
  try {
    const res = await listMesMaterialItemIssueLog(materialItemId)
    issueLogs.value = res?.code === 200 ? (res.data ?? []) : []
    if (res?.code !== 200)
      toast.error(res?.msg || '发料记录加载失败')
  }
  finally {
    logLoading.value = false
  }
}

const openIssue = (row: IssueReceiptItemRow) => {
  if (!row.id) {
    toast.error('发料明细不存在')
    return
  }
  issueRow.value = row
  issueInput.value = ''
  issueVisible.value = true
  loadStock(row.itemCode)
  loadIssueLogs(row.id)
}

const closeIssue = () => {
  if (issueSaving.value)
    return
  issueVisible.value = false
}

const saveIssue = async () => {
  const row = issueRow.value
  if (!row?.id || issueSaving.value)
    return
  const nums = Number(String(issueInput.value).trim())
  if (!Number.isFinite(nums) || nums <= 0) {
    toast.error('请输入大于 0 的数量')
    return
  }
  issueSaving.value = true
  try {
    const res = await addMesMaterialItemIssueLog({ materialItemId: row.id, nums })
    if (res?.code !== 200) {
      toast.error(res?.msg || '保存失败')
      return
    }
    row.issueNums = res.data?.issueNums ?? nums
    issueInput.value = ''
    toast.success('已保存')
    await loadIssueLogs(row.id)
  }
  finally {
    issueSaving.value = false
  }
}

const handleRefresh = async () => {
  await getList()
  uni.stopPullDownRefresh()
}

onLoad(async (options) => {
  if (options?.moNo)
    moNo.value = decodeURIComponent(String(options.moNo))
  await getList()
})

onPullDownRefresh(handleRefresh)
</script>

<template>
  <view class="show_search_row">
    <view class="mo-tip">
      工单号：{{ moNo || '-' }}
    </view>
    <wd-button size="small" :loading="btnLoading" @click="getList">
      刷新
    </wd-button>
  </view>

  <wd-table :data="dataArray" :span-method="handleSpan">
    <wd-table-column prop="itemCode" label="品号" fixed align="center" :width="120" />
    <wd-table-column prop="itemName" label="品名" align="left" :width="280">
      <template #value="{ row }">
        {{ row.itemName || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="mb005" label="类型" align="center" :width="90">
      <template #value="{ row }">
        {{ getOptionsLabel(mb005Options, row.mb005 || '') || row.mb005 || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="docNo" label="领料单号" align="center" :width="170">
      <template #value="{ row }">
        {{ row.docNo || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="lotCode" label="批号" align="center" :width="120">
      <template #value="{ row }">
        {{ row.lotCode || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="warehouseCode" label="仓库" align="center" :width="140">
      <template #value="{ row }">
        {{ row.warehouseName || row.warehouseCode || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="binCode" label="库位" align="center" :width="110">
      <template #value="{ row }">
        {{ row.binCode || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="e10Nums" label="数量" align="center" :width="100">
      <template #value="{ row }">
        {{ formatNums(row.e10Nums) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="issueNums" label="仓库发料量" align="center" :width="120">
      <template #value="{ row }">
        <text class="issue-nums" @click.stop="openIssue(row)">
          {{ formatNums(row.issueNums) }}
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="ineffectiveDate" label="有效期" align="center" :width="120">
      <template #value="{ row }">
        {{ formatIneffectiveDate(row.ineffectiveDate) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="status" label="审核状态" align="center" :width="100">
      <template #value="{ row }">
        {{ getOptionsLabel(approveStatusOptions, row.status || '') || row.status || '-' }}
      </template>
    </wd-table-column>
  </wd-table>

  <wd-popup v-model="issueVisible" position="center" custom-class="issue-popup" @close="closeIssue">
    <view class="issue-dialog">
      <view class="issue-dialog__head">
        <view>
          <view class="issue-dialog__title">
            {{ issueRow?.itemCode || '-' }} {{ issueRow?.itemName || '' }}
          </view>
          <view class="issue-dialog__meta">
            批号 {{ issueRow?.lotCode || '-' }} · 当前仓库发料量 {{ formatNums(issueRow?.issueNums) }}
          </view>
        </view>
        <text class="issue-dialog__close" @click="closeIssue">关闭</text>
      </view>

      <view class="issue-section__title">
        库位
      </view>
      <view class="grid grid--stock grid--head">
        <text>仓库</text>
        <text>库位</text>
        <text>批号</text>
        <text>库存</text>
        <text>有效期</text>
      </view>
      <scroll-view scroll-y class="issue-scroll">
        <view v-if="stockLoading" class="issue-empty">
          库位加载中
        </view>
        <view v-else-if="!stockList.length" class="issue-empty">
          暂无库位
        </view>
        <view v-for="(item, index) in stockList" :key="`${item.warehouseCode}-${item.binCode}-${item.lotCode}-${index}`" class="grid grid--stock">
          <text>{{ item.warehouseName || item.warehouseCode || '-' }}</text>
          <text>{{ item.binCode || '-' }}</text>
          <text>{{ item.lotCode || '-' }}</text>
          <text>{{ formatNums(item.inventoryQty) }}</text>
          <text>{{ formatIneffectiveDate(item.ineffectiveDate) }}</text>
        </view>
      </scroll-view>

      <view class="issue-form">
        <wd-input v-model="issueInput" custom-class="issue-form__input" type="digit" placeholder="请输入本次发料数量" />
        <wd-button type="primary" :loading="issueSaving" @click="saveIssue">
          确认
        </wd-button>
      </view>

      <view class="issue-section__title">
        发料记录
      </view>
      <view class="grid grid--log grid--head">
        <text>数量</text>
        <text>操作人</text>
        <text>时间</text>
      </view>
      <scroll-view scroll-y class="issue-scroll issue-scroll--log">
        <view v-if="logLoading" class="issue-empty">
          记录加载中
        </view>
        <view v-else-if="!issueLogs.length" class="issue-empty">
          暂无发料记录
        </view>
        <view v-for="item in issueLogs" :key="item.id" class="grid grid--log">
          <text>{{ formatNums(item.nums) }}</text>
          <text>{{ item.createBy || '-' }}</text>
          <text>{{ formatDate(item.createTime, true) }}</text>
        </view>
      </scroll-view>
    </view>
  </wd-popup>
</template>

<style lang="scss" scoped>
.show_search_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  margin-bottom: 20rpx;
}

.mo-tip {
  font-size: 28rpx;
  color: var(--wot-color-tip, #666);
}

.issue-nums {
  color: var(--wot-color-theme, #4d80f0);
}

:deep(.issue-popup) {
  width: 92vw;
  max-width: 1280px;
  border-radius: 16rpx;
  overflow: hidden;
  background: #fff;
}

.issue-dialog {
  box-sizing: border-box;
  padding: 28rpx 32rpx 20rpx;
  color: #303133;
  background: #fff;
}

.issue-dialog text {
  color: #303133;
}

.issue-dialog__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 16rpx;
}

.issue-dialog__title {
  font-size: 32rpx;
  font-weight: 600;
  color: #303133;
}

.issue-dialog__meta {
  margin-top: 6rpx;
  font-size: 26rpx;
  color: #606266;
}

.issue-dialog__close {
  flex-shrink: 0;
  font-size: 26rpx;
  color: var(--wot-color-theme, #4d80f0);
}

.issue-section__title {
  margin: 8rpx 0;
  font-size: 28rpx;
  font-weight: 600;
  color: #303133;
}

.issue-scroll {
  height: 28vh;
}

.issue-scroll--log {
  height: 20vh;
}

.grid {
  display: grid;
  align-items: center;
  column-gap: 12rpx;
  min-height: 64rpx;
  padding: 8rpx 12rpx;
  font-size: 26rpx;
  color: #303133;
  background: #fff;
  border-bottom: 1px solid #ebeef5;
}

.grid--head {
  font-weight: 600;
  color: #303133;
  background: #f5f7fa;
}

.grid--stock {
  grid-template-columns: 1.6fr 1fr 1.3fr 0.8fr 1.2fr;
}

.grid--log {
  grid-template-columns: 1fr 1fr 1.8fr;
}

.issue-empty {
  padding: 24rpx 12rpx;
  font-size: 26rpx;
  color: #909399;
}

.issue-form {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 16rpx 0 8rpx;
}

:deep(.issue-form__input) {
  flex: 1;
  background: #fff;
}

:deep(.issue-form__input .wd-input__inner) {
  color: #303133;
}
</style>
