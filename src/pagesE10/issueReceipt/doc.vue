<script setup lang="ts">
import type { SpanMethodParams } from '@wot-ui/ui/components/wd-table/types'
import type { Options } from '@/types/common/options'
import type { ItemStock } from '@/types/e10/itemStock'
import type { MesMaterialIssuePlan } from '@/types/production/mesMaterialIssuePlan'
import type { MesMaterialItem } from '@/types/production/mesMaterialItem'
import type { MesMaterialItemLog } from '@/types/production/mesMaterialItemLog'
import { onLoad, onPullDownRefresh } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { addMesMaterialItemIssueLog, approveMesMaterialPicking, createMesMaterialPicking, listItemStock, listMesMaterialItem, listMesMaterialItemIssueLog, previewMesMaterialPicking, syncMesMaterialFromIssue } from '@/api/production/mesMaterial'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { getOptionsLabel } from '@/utils/tools'

definePage({
  name: 'e10IssueReceiptByDoc',
  style: {
    navigationBarTitleText: '领料单汇总',
    enablePullDownRefresh: true,
  },
})

interface IssueReceiptDocDetailRow extends MesMaterialItem {
  docRowSpan: number
  itemRowSpan: number
  lotRowSpan: number
}

const toast = useGlobalToast()
const btnLoading = ref(false)
const moNo = ref('')
const dataArray = ref<IssueReceiptDocDetailRow[]>([])
const issueVisible = ref(false)
const issueSaving = ref(false)
const issueInput = ref('')
const issueRow = ref<IssueReceiptDocDetailRow | null>(null)
const stockList = ref<ItemStock[]>([])
const issueLogs = ref<MesMaterialItemLog[]>([])
const stockLoading = ref(false)
const logLoading = ref(false)
const planLoading = ref(false)
const planCreating = ref(false)
const planVisible = ref(false)
const plan = ref<MesMaterialIssuePlan | null>(null)
const approvingDocNo = ref('')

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

const docMergeProps = ['docNo', 'status', 'createBy', 'createTime']
const itemMergeProps = ['itemCode', 'itemName']
const lotMergeProps = ['lotCode']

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

const buildDocDetailRows = (list: MesMaterialItem[]): IssueReceiptDocDetailRow[] => {
  const grouped = new Map<string, MesMaterialItem[]>()
  for (const item of list) {
    const key = String(item.docNo || '').trim() || '-'
    const arr = grouped.get(key) || []
    arr.push(item)
    grouped.set(key, arr)
  }

  const rows: IssueReceiptDocDetailRow[] = []
  for (const [, items] of grouped) {
    const sorted = [...items].sort((a, b) => {
      const itemCompare = String(a.itemCode || '').localeCompare(String(b.itemCode || ''))
      if (itemCompare !== 0)
        return itemCompare
      return String(a.lotCode || '').localeCompare(String(b.lotCode || ''))
    })
    const docRowSpan = sorted.length
    const itemSpans = spanSizes(sorted, row => String(row.itemCode || ''))
    const lotSpans = spanSizes(sorted, row => `${row.itemCode || ''}@@${row.lotCode || ''}`)
    sorted.forEach((item, index) => {
      rows.push({
        ...item,
        docRowSpan: index === 0 ? docRowSpan : 0,
        itemRowSpan: itemSpans[index],
        lotRowSpan: lotSpans[index],
      })
    })
  }
  return rows
}

/** 连续相同的行：首行返回合并行数，其余返回 0。 */
const spanSizes = (rows: MesMaterialItem[], keyOf: (row: MesMaterialItem) => string) => {
  const spans = Array.from({ length: rows.length }, () => 1)
  let index = 0
  while (index < rows.length) {
    const key = keyOf(rows[index])
    let end = index + 1
    while (end < rows.length && keyOf(rows[end]) === key)
      end++
    spans[index] = end - index
    for (let cursor = index + 1; cursor < end; cursor++)
      spans[cursor] = 0
    index = end
  }
  return spans
}

const handleSpan = ({ row, column }: SpanMethodParams) => {
  const prop = column.prop
  const rowspan = docMergeProps.includes(prop)
    ? (row.docRowSpan ?? 1)
    : itemMergeProps.includes(prop)
      ? (row.itemRowSpan ?? 1)
      : lotMergeProps.includes(prop)
        ? (row.lotRowSpan ?? 1)
        : 1
  return {
    rowspan,
    colspan: rowspan > 0 ? 1 : 0,
  }
}

/** 进入页面时按品号+批号+仓库+库位追加发料，已有主键不改，数量变化则更新 */
const syncMaterial = async (workOrderNo: string) => {
  try {
    const res = await syncMesMaterialFromIssue(workOrderNo)
    if (res?.code !== 200)
      console.warn('[issueReceipt doc] sync material', res?.msg)
  }
  catch (err) {
    console.error('[issueReceipt doc] sync material failed', err)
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
    dataArray.value = buildDocDetailRows(list)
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

const openIssue = (row: IssueReceiptDocDetailRow) => {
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

const openCreate = async () => {
  if (!moNo.value) {
    toast.error('工单号不能为空')
    return
  }
  if (planLoading.value || planCreating.value)
    return
  planLoading.value = true
  try {
    const res = await previewMesMaterialPicking(moNo.value)
    if (res?.code !== 200) {
      toast.error(res?.msg || '预排领料单失败')
      return
    }
    const lines = res.data?.lines ?? []
    if (!lines.length) {
      toast.error('没有可创建的领料明细')
      return
    }
    plan.value = res.data
    planVisible.value = true
  }
  catch (err) {
    toast.error(err instanceof Error ? err.message : '预排领料单失败')
  }
  finally {
    planLoading.value = false
  }
}

const closePlan = () => {
  if (planCreating.value)
    return
  planVisible.value = false
}

const approveDoc = (row: IssueReceiptDocDetailRow) => {
  const docNo = String(row.docNo || '').trim()
  if (!docNo || row.status === 'Y' || approvingDocNo.value)
    return
  uni.showModal({
    title: '审核领料单',
    content: `确认审核 ${docNo}？将先按仓库发料量更新领料数量，成功后再审核。`,
    success: async (result) => {
      if (!result.confirm)
        return
      approvingDocNo.value = docNo
      try {
        const res = await approveMesMaterialPicking(docNo)
        if (res?.code !== 200) {
          toast.error(res?.msg || '审核失败')
          return
        }
        toast.success('已审核')
        await getList()
      }
      catch (err) {
        toast.error(err instanceof Error ? err.message : '审核失败')
      }
      finally {
        approvingDocNo.value = ''
      }
    },
  })
}

const confirmCreate = async () => {
  if (!moNo.value || planCreating.value)
    return
  planCreating.value = true
  try {
    const res = await createMesMaterialPicking(moNo.value)
    if (res?.code !== 200) {
      toast.error(res?.msg || '创建领料单失败')
      return
    }
    const docNos = res.data?.docNos ?? []
    planVisible.value = false
    toast.success(docNos.length ? `已创建 ${docNos.join('、')}` : '领料单已创建')
    await getList()
  }
  catch (err) {
    toast.error(err instanceof Error ? err.message : '创建领料单失败')
  }
  finally {
    planCreating.value = false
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
    <view class="header-actions">
      <wd-button size="small" type="primary" :loading="planLoading" @click="openCreate">
        创建领料单
      </wd-button>
      <wd-button size="small" :loading="btnLoading" @click="getList">
        刷新
      </wd-button>
    </view>
  </view>

  <wd-table :data="dataArray" :span-method="handleSpan">
    <wd-table-column prop="docNo" label="领料单号" fixed align="center" :width="170" />
    <wd-table-column prop="itemCode" label="品号" align="center" :width="120" />
    <wd-table-column prop="itemName" label="品名" align="left" :width="280">
      <template #value="{ row }">
        {{ row.itemName || '-' }}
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
    <wd-table-column prop="mb005" label="类型" align="center" :width="90">
      <template #value="{ row }">
        {{ getOptionsLabel(mb005Options, row.mb005 || '') || row.mb005 || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="status" label="审核状态" align="center" :width="100">
      <template #value="{ row }">
        <text
          v-if="row.status !== 'Y'"
          class="approve-link"
          @click.stop="approveDoc(row)"
        >
          {{ approvingDocNo === row.docNo ? '审核中' : (getOptionsLabel(approveStatusOptions, row.status || '') || '未审核') }}
        </text>
        <text v-else>
          {{ getOptionsLabel(approveStatusOptions, row.status || '') || row.status || '-' }}
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="createBy" label="创建人" align="center" :width="100">
      <template #value="{ row }">
        {{ row.createBy || '-' }}
      </template>
    </wd-table-column>
    <wd-table-column prop="createTime" label="创建时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDate(row.createTime, true) }}
      </template>
    </wd-table-column>
  </wd-table>

  <wd-popup v-model="planVisible" position="center" custom-class="issue-popup" @close="closePlan">
    <view class="issue-dialog">
      <view class="issue-dialog__head">
        <view>
          <view class="issue-dialog__title">
            确认创建领料单
          </view>
          <view class="issue-dialog__meta">
            {{ plan?.workCenterName || plan?.workCenterCode || '-' }} · {{ plan?.docCount || 1 }} 张单据 · {{ plan?.lines?.length || 0 }} 行
          </view>
        </view>
        <text class="issue-dialog__close" @click="closePlan">关闭</text>
      </view>
      <scroll-view scroll-x scroll-y class="plan-scroll">
        <view class="plan-table">
          <view class="grid grid--plan grid--head">
            <text>单据类型</text>
            <text>品号</text>
            <text>品名</text>
            <text>批号</text>
            <text>仓库</text>
            <text>库位</text>
            <text>需领用量</text>
            <text>已领用量</text>
            <text>本次申请数量</text>
            <text>有效期</text>
          </view>
          <view v-for="(item, index) in plan?.lines || []" :key="`${item.itemCode}-${item.lotCode}-${item.binCode}-${index}`" class="grid grid--plan">
            <text>{{ item.docTypeName || item.docTypeNo || '-' }}</text>
            <text>{{ item.itemCode || '-' }}</text>
            <text>{{ item.itemName || '-' }}</text>
            <text>{{ item.lotCode || '-' }}</text>
            <text>{{ item.warehouseName || item.warehouseCode || '-' }}</text>
            <text>{{ item.binCode || '-' }}</text>
            <text>{{ formatNums(item.requIncludeMultQty) }}</text>
            <text>{{ formatNums(item.issuedQty) }}</text>
            <text>{{ formatNums(item.qty) }}</text>
            <text>{{ formatIneffectiveDate(item.ineffectiveDate) }}</text>
          </view>
        </view>
      </scroll-view>
      <view class="issue-form">
        <wd-button plain :disabled="planCreating" @click="closePlan">
          取消
        </wd-button>
        <wd-button type="primary" :loading="planCreating" @click="confirmCreate">
          确认创建
        </wd-button>
      </view>
    </view>
  </wd-popup>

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

.header-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.issue-nums {
  color: var(--wot-color-theme, #4d80f0);
}

.approve-link {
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

.plan-scroll {
  height: 46vh;
}

.plan-table {
  min-width: 1480px;
}

.grid--plan {
  grid-template-columns: 180px 110px 220px 130px 140px 110px 110px 110px 130px 120px;
}

.grid--plan text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
