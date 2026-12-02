<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { ProductionLogDayLine, ProductionLogLot, ProductionLogMaterial, ProductionLogView } from '@/types/production/productionLog'
import { onLoad } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

definePage({
  name: 'mesLotDayLineProductionLog',
  style: {
    navigationBarTitleText: '生产记录表',
  },
})

const NOTE_LEFT = '订单完成情况(不良原因分类:A-脏污 B-变形 C-印刷不良 D-色差 E-破损 F-划伤 G-气泡 H-料体不足  J-烫坏 K-调机损坏 L-折坏)\n1.实际产量=入库数量\n2.生产数量=入库数量+生产不良+成品取样量\n3.标准用量=生产数量*BOM用量\n4.生产用量=上料数量-良品剩余量-来料不良退料+来料多余-来料不足\n5.理论产量=生产用量/BOM用量'
const NOTE_RIGHT = '6.损耗数量=物料取样量+生产不良(含单位为kg的通过称重收集到的损耗量之和)\n7.损耗率%=损耗数量/标准用量×100%；损耗率控制范围按照已签批文件规定的执行\n8.物料平衡率%=(实际产量+损耗数量)/理论产量×100%\n9.半成品料体物料平衡率标准范围:液态类料体98%-102%；膏霜乳液类/蜡基类/粉类:97%-102%\n10.灌包装材料和裸品的物料平衡率标准范围:98%-102%\n注:1.对于半成品收集到的损耗量之和填入生产不良栏.\n    2.裸品取样量拆解到物料取样量,裸品不良拆解到物料生产不良'

const toast = useGlobalToast()
const loading = ref(false)
const emptyTip = ref('')
const lotNo = ref('')
const report = ref<ProductionLogView>()

interface MaterialRow {
  key: string
  span: number
  showGroup: boolean
  material: ProductionLogMaterial
  lot: ProductionLogLot
}

interface DayRow {
  key: string
  span: number
  showGroup: boolean
  line: ProductionLogDayLine
  lpItemCode: string
  lpSampleNums: string
  lpDefectiveNums: string
}

const readTextQuery = (options: Record<string, unknown> | undefined, key: string) => {
  const pick = (value: unknown) => {
    if (value == null || value === '')
      return ''
    const text = String(value)
    try {
      return decodeURIComponent(text)
    }
    catch {
      return text
    }
  }
  const direct = pick(options?.[key])
  if (direct)
    return direct
  const pages = getCurrentPages()
  const current = pages[pages.length - 1] as { options?: Record<string, string> } | undefined
  return pick(current?.options?.[key])
}

const cellText = (value?: string | number) => {
  if (value == null)
    return ''
  return String(value)
}

const materialRows = computed<MaterialRow[]>(() => {
  const rows: MaterialRow[] = []
  for (const material of report.value?.materials || []) {
    const lots = material.lots?.length ? material.lots : [{}]
    lots.forEach((lot, index) => {
      rows.push({
        key: `${material.materialCode || material.seq}-${index}`,
        span: lots.length,
        showGroup: index === 0,
        material,
        lot,
      })
    })
  }
  return rows
})

const dayRows = computed<DayRow[]>(() => {
  const rows: DayRow[] = []
  ;(report.value?.dayLines || []).forEach((line, lineIndex) => {
    const lpList = line.lpList?.length ? line.lpList : [{}]
    lpList.forEach((lp, index) => {
      rows.push({
        key: `${line.workDate}-${line.shift}-${lineIndex}-${index}`,
        span: lpList.length,
        showGroup: index === 0,
        line,
        lpItemCode: lp.itemCode || '',
        lpSampleNums: lp.sampleNums || '',
        lpDefectiveNums: lp.defectiveNums || '',
      })
    })
  })
  return rows
})

const loadReport = async () => {
  if (!lotNo.value) {
    emptyTip.value = '生产批为空'
    return
  }
  loading.value = true
  emptyTip.value = ''
  report.value = undefined
  try {
    const res = await http.get<ApiResult<ProductionLogView>>(
      `/production/mesLot/productionLog/${encodeURIComponent(lotNo.value)}`,
    )
    if (res?.code === 200 && res.data) {
      report.value = res.data
      return
    }
    emptyTip.value = res?.msg || '生产记录表加载失败'
    toast.error(emptyTip.value)
  }
  catch (error) {
    console.error('[productionLog] load failed', error)
    emptyTip.value = '生产记录表加载失败'
    toast.error(emptyTip.value)
  }
  finally {
    loading.value = false
  }
}

onLoad((query) => {
  lotNo.value = readTextQuery(query as Record<string, unknown> | undefined, 'lotNo')
  loadReport()
})
</script>

<template>
  <view class="page">
    <view v-if="loading" class="state-tip">
      加载中...
    </view>
    <view v-else-if="emptyTip" class="state-tip">
      {{ emptyTip }}
    </view>
    <template v-else-if="report">
      <view class="sheet-title">
        生产记录表
      </view>
      <scroll-view scroll-x class="table-scroll">
        <table class="info-table">
          <tbody>
            <tr>
              <th>客户</th>
              <td>{{ cellText(report.customerName) }}</td>
              <th>订单号</th>
              <td>{{ cellText(report.orderNo) }}</td>
              <th>品名/规格</th>
              <td>{{ cellText(report.productName) }}</td>
              <th>产品代码</th>
              <td>{{ cellText(report.productNo) }}</td>
            </tr>
            <tr>
              <th>工单/MES批次</th>
              <td>{{ cellText(report.lotNo) }}</td>
              <th>计划数量</th>
              <td>{{ cellText(report.planQuantity) }}</td>
              <th>生产数量</th>
              <td>{{ cellText(report.productNums) }}</td>
              <th>实际产量</th>
              <td>{{ cellText(report.actualNums) }}</td>
            </tr>
          </tbody>
        </table>
      </scroll-view>

      <scroll-view scroll-x class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th rowspan="2">
                序号
              </th>
              <th rowspan="2">
                物料代码
              </th>
              <th rowspan="2">
                单位
              </th>
              <th rowspan="2" class="col-name">
                物料名称
              </th>
              <th rowspan="2">
                BOM用量
              </th>
              <th rowspan="2">
                标准用量
              </th>
              <th rowspan="2">
                生产用量
              </th>
              <th rowspan="2" class="col-lot">
                批号
              </th>
              <th rowspan="2">
                上料数量
              </th>
              <th rowspan="2">
                批号生产用量
              </th>
              <th rowspan="2">
                良品剩余量
              </th>
              <th rowspan="2">
                物料取样数量
              </th>
              <th colspan="2">
                生产不良
              </th>
              <th colspan="2">
                来料不良
              </th>
              <th colspan="2">
                来料差异
              </th>
              <th rowspan="2">
                理论产量
              </th>
              <th rowspan="2">
                损耗率%
              </th>
              <th rowspan="2">
                物料平衡率%
              </th>
              <th rowspan="2">
                物料平衡率标准
              </th>
              <th rowspan="2" class="col-reason">
                原因分析说明
              </th>
              <th rowspan="2" class="col-return">
                良品入库退料
              </th>
            </tr>
            <tr>
              <th>数量</th>
              <th>原因</th>
              <th>数量</th>
              <th>原因</th>
              <th>来料多余</th>
              <th>来料不足</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!materialRows.length">
              <td colspan="24" class="empty-cell">
                暂无物料记录
              </td>
            </tr>
            <tr v-for="row in materialRows" :key="row.key">
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.material.seq) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.material.materialCode) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.material.unit) }}
              </td>
              <td v-if="row.showGroup" class="col-name left" :rowspan="row.span">
                {{ cellText(row.material.materialName) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.material.bomNums) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.material.standardNums) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.material.usageSum) }}
              </td>
              <td class="col-lot">
                {{ cellText(row.lot.lotCode) }}
              </td>
              <td>{{ cellText(row.lot.upNums) }}</td>
              <td>{{ cellText(row.lot.usageNums) }}</td>
              <td>{{ cellText(row.lot.remainNums) }}</td>
              <td>{{ cellText(row.lot.samplingNums) }}</td>
              <td>{{ cellText(row.lot.defectiveNums) }}</td>
              <td class="left">
                {{ cellText(row.lot.defectiveReason) }}
              </td>
              <td>{{ cellText(row.lot.incomingDefectNums) }}</td>
              <td class="left">
                {{ cellText(row.lot.incomingDefectReason) }}
              </td>
              <td>{{ cellText(row.lot.incomingMoreNums) }}</td>
              <td>{{ cellText(row.lot.incomingLessNums) }}</td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.material.theoryNums) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.material.lossRate) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.material.balanceRate) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.material.balanceStandard) }}
              </td>
              <td v-if="row.showGroup" class="col-reason left" :rowspan="row.span">
                {{ cellText(row.material.reason) }}
              </td>
              <td class="col-return left">
                {{ cellText(row.lot.returnText) }}
              </td>
            </tr>
          </tbody>
        </table>
      </scroll-view>

      <view class="note-grid">
        <text class="note">{{ NOTE_LEFT }}</text>
        <text class="note">{{ NOTE_RIGHT }}</text>
      </view>

      <scroll-view scroll-x class="table-scroll">
        <table class="data-table day-table">
          <thead>
            <tr>
              <th>生产日期</th>
              <th>班别</th>
              <th>线号</th>
              <th>线长</th>
              <th>批号</th>
              <th>生产数量</th>
              <th>入库数量</th>
              <th>生产不良</th>
              <th>取样量</th>
              <th>裸品品号</th>
              <th>裸品取样数量</th>
              <th>裸品生产不良</th>
              <th>取样原因</th>
              <th>生产件数</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!dayRows.length">
              <td colspan="14" class="empty-cell">
                暂无班次记录
              </td>
            </tr>
            <tr v-for="row in dayRows" :key="row.key">
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.workDate) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.shift) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.lineNo) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.leader) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.lotCode) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.productNums) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.inboundNums) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.defectiveNums) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.sampleNums) }}
              </td>
              <td>{{ cellText(row.lpItemCode) }}</td>
              <td>{{ cellText(row.lpSampleNums) }}</td>
              <td>{{ cellText(row.lpDefectiveNums) }}</td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.sampleReason) }}
              </td>
              <td v-if="row.showGroup" :rowspan="row.span">
                {{ cellText(row.line.pieceNums) }}
              </td>
            </tr>
            <tr v-if="dayRows.length" class="total-row">
              <td colspan="5">
                合计
              </td>
              <td>{{ cellText(report.totalProductNums) }}</td>
              <td>{{ cellText(report.totalInboundNums) }}</td>
              <td>{{ cellText(report.totalDefectiveNums) }}</td>
              <td>{{ cellText(report.totalSampleNums) }}</td>
              <td />
              <td>{{ cellText(report.totalLpSampleNums) }}</td>
              <td>{{ cellText(report.totalLpDefectiveNums) }}</td>
              <td />
              <td />
            </tr>
          </tbody>
        </table>
      </scroll-view>

      <view class="sign-row">
        <view class="sign-item">
          <text class="sign-label">记录人/时间</text>
          <text class="sign-value">{{ cellText(report.recorder) }}</text>
        </view>
        <view class="sign-item">
          <text class="sign-label">审核人/时间</text>
          <text class="sign-value">{{ cellText(report.auditor) }}</text>
        </view>
        <view class="sign-item">
          <text class="sign-label">复核人/时间</text>
          <text class="sign-value">{{ cellText(report.reviewer) }}</text>
        </view>
      </view>
      <view class="doc-no">
        {{ cellText(report.docNo) }}
      </view>
    </template>
  </view>
</template>

<style lang="scss" scoped>
.page {
  min-height: 100%;
  padding: 16rpx 16rpx 48rpx;
  background: #f3f5f8;
  color: #303133;
}

.state-tip {
  padding: 80rpx 0;
  text-align: center;
  color: #909399;
  font-size: 28rpx;
}

.sheet-title {
  margin-bottom: 12rpx;
  text-align: center;
  font-size: 36rpx;
  font-weight: 700;
  color: #1f2a37;
}

.table-scroll {
  width: 100%;
  margin-bottom: 16rpx;
}

.info-table,
.data-table {
  border-collapse: collapse;
  background: #ffffff;
  table-layout: fixed;
}

.info-table {
  min-width: 1400rpx;
  width: 100%;
}

.info-table th,
.info-table td,
.data-table th,
.data-table td {
  border: 1rpx solid #dcdfe6;
  padding: 10rpx 8rpx;
  font-size: 22rpx;
  line-height: 1.4;
  text-align: center;
  word-break: break-all;
  vertical-align: middle;
}

.info-table th,
.data-table th {
  background: #f5f7fa;
  font-weight: 600;
  color: #303133;
}

.info-table th {
  width: 140rpx;
}

.info-table td {
  min-width: 180rpx;
}

.data-table {
  min-width: 2800rpx;
}

.data-table th,
.data-table td {
  min-width: 96rpx;
}

.col-name {
  width: 280rpx;
  min-width: 280rpx;
}

.col-lot,
.col-reason,
.col-return {
  min-width: 160rpx;
}

.left {
  text-align: left;
}

.empty-cell {
  padding: 28rpx 0;
  color: #909399;
}

.note-grid {
  display: flex;
  gap: 16rpx;
  margin-bottom: 16rpx;
  padding: 16rpx;
  background: #ffffff;
  border: 1rpx solid #dcdfe6;
}

.note {
  flex: 1;
  min-width: 0;
  white-space: pre-line;
  font-size: 22rpx;
  line-height: 1.55;
  color: #303133;
}

.day-table {
  min-width: 1800rpx;
}

.total-row td {
  font-weight: 700;
  background: #fafafa;
}

.sign-row {
  display: flex;
  gap: 16rpx;
  margin-top: 8rpx;
  padding: 16rpx;
  background: #ffffff;
  border: 1rpx solid #dcdfe6;
}

.sign-item {
  flex: 1;
  min-width: 0;
}

.sign-label {
  display: block;
  margin-bottom: 8rpx;
  font-size: 22rpx;
  font-weight: 600;
  color: #606266;
}

.sign-value {
  display: block;
  min-height: 40rpx;
  font-size: 26rpx;
  word-break: break-all;
}

.doc-no {
  margin-top: 12rpx;
  text-align: right;
  font-size: 22rpx;
  color: #606266;
}
</style>
