<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { MesLot } from '@/types/production/mesLot'
import type { WorkInstructionArchive, WorkInstructionEquipmentType, WorkInstructionView } from '@/types/project/workInstruction'
import { onLoad } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { buildWorkInstructionView } from '@/utils/production/workInstruction'
import http from '@/utils/request'

definePage({
  name: 'mesLotDayLineWorkInstruction',
  style: {
    navigationBarTitleText: '作业指导书',
  },
})

interface ScheduleStandard {
  archiveId?: number | string
}

const toast = useGlobalToast()
const loading = ref(false)
const emptyTip = ref('')
const lotNo = ref('')
const productNo = ref('')
const archive = ref<WorkInstructionArchive>({})
const viewData = ref<WorkInstructionView>()

const bomLevelCount = computed(() => viewData.value?.bomRows[0]?.levels.length || 0)

const operatorRows = computed(() => [
  { label: '编制', name: archive.value.fqUser, time: archive.value.fqTime },
  { label: '审核', name: archive.value.firstUser, time: archive.value.firstTime },
  { label: '复核', name: archive.value.confirmer, time: archive.value.confirmTime },
  { label: '批准', name: archive.value.shUser, time: archive.value.shTime },
])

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
  const fromPage = pick(current?.options?.[key])
  if (fromPage)
    return fromPage
  // #ifdef H5
  if (typeof window !== 'undefined') {
    const hashQuery = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : ''
    const searchQuery = window.location.search.startsWith('?') ? window.location.search.slice(1) : ''
    const params = new URLSearchParams(hashQuery || searchQuery)
    return pick(params.get(key))
  }
  // #endif
  return ''
}

const formatOpTime = (time?: string) => {
  if (!time)
    return ''
  const parsed = dayjs(time)
  if (!parsed.isValid() || parsed.year() < 1900)
    return ''
  return parsed.format('YYYY-MM-DD')
}

const operatorText = (name?: string, time?: string) => {
  const user = String(name || '').trim()
  const date = formatOpTime(time)
  if (!user && !date)
    return '-'
  if (!date)
    return user || '-'
  return `${user || '-'} (${date})`
}

const showText = (value?: string | number) => {
  if (value == null || value === '')
    return '-'
  return String(value)
}

const previewImages = (urls: string[], current: string) => {
  if (!urls.length)
    return
  uni.previewImage({ urls, current })
}

const unwrapData = <T>(res: T | ApiResult<T> | undefined): T | undefined => {
  if (!res)
    return undefined
  if (typeof res === 'object' && res !== null && 'code' in res)
    return (res as ApiResult<T>).code === 200 ? (res as ApiResult<T>).data : undefined
  return res as T
}

const unwrapList = <T>(res: T[] | ApiResult<T[]> | undefined): T[] => {
  if (!res)
    return []
  if (Array.isArray(res))
    return res
  return res.code === 200 ? (res.data ?? []) : []
}

const loadWorkInstruction = async () => {
  loading.value = true
  emptyTip.value = ''
  viewData.value = undefined
  try {
    let lot: MesLot | undefined
    if (lotNo.value) {
      const lotRes = await http.get<ApiResult<MesLot>>(
        `/production/mesLotActual/getByLotNo/${encodeURIComponent(lotNo.value)}`,
        undefined,
        { skipLoading: true },
      )
      lot = unwrapData(lotRes)
    }
    const code = String(lot?.productNo || productNo.value || '').trim()
    if (!code) {
      emptyTip.value = '未找到品号，无法查看作业指导书'
      return
    }
    const standardRes = await http.get<ApiResult<ScheduleStandard>>(
      `/order/scheduleStandard/getByCode/${encodeURIComponent(code)}`,
      undefined,
      { skipLoading: true },
    )
    const archiveId = unwrapData(standardRes)?.archiveId
    if (!archiveId) {
      emptyTip.value = '该品号还没有作业指导书'
      return
    }
    const [archiveRes, equipmentRes] = await Promise.all([
      http.get<ApiResult<WorkInstructionArchive>>(`/project/archive/${archiveId}`, undefined, { skipLoading: true }),
      http.get<WorkInstructionEquipmentType[] | ApiResult<WorkInstructionEquipmentType[]>>(
        '/production/equipmentType/all',
        undefined,
        { skipLoading: true },
      ),
    ])
    const archiveData = unwrapData(archiveRes)
    if (!archiveData) {
      emptyTip.value = '作业指导书不存在'
      return
    }
    archive.value = archiveData
    viewData.value = buildWorkInstructionView(archiveData, unwrapList(equipmentRes), {
      customerName: lot?.customerName,
      productName: lot?.productName,
      productNo: code,
    })
  }
  catch (error) {
    console.error('[workInstruction] load failed', error)
    emptyTip.value = '作业指导书加载失败'
    toast.error('作业指导书加载失败')
  }
  finally {
    loading.value = false
  }
}

onLoad((query) => {
  lotNo.value = readTextQuery(query as Record<string, unknown> | undefined, 'lotNo')
  productNo.value = readTextQuery(query as Record<string, unknown> | undefined, 'productNo')
  loadWorkInstruction()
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
    <template v-else-if="viewData">
      <view class="card">
        <view class="card-title">
          作业指导书
          <text v-if="viewData.sopCode" class="card-title-sub">
            （{{ viewData.sopCode }}）
          </text>
        </view>
        <view class="info-grid">
          <view class="info-item">
            <text class="info-label">客户</text>
            <text class="info-value">{{ showText(viewData.lot.customerName) }}</text>
          </view>
          <view class="info-item">
            <text class="info-label">品名</text>
            <text class="info-value">{{ showText(viewData.lot.productName) }}</text>
          </view>
          <view class="info-item">
            <text class="info-label">品号</text>
            <text class="info-value">{{ showText(viewData.lot.productNo) }}</text>
          </view>
          <view v-for="item in operatorRows" :key="item.label" class="info-item">
            <text class="info-label">{{ item.label }}</text>
            <text class="info-value">{{ operatorText(item.name, item.time) }}</text>
          </view>
        </view>
      </view>

      <view class="card">
        <view class="card-title">净含量</view>
        <view v-if="!viewData.contents.length" class="section-empty">暂无数据</view>
        <scroll-view v-else scroll-x class="table-scroll">
          <view class="sheet sheet-content">
            <view class="sheet-row sheet-head">
              <text class="cell cell-code">半成品品号</text>
              <text class="cell cell-name">半成品品名</text>
              <text class="cell cell-spec">规格</text>
              <text class="cell cell-limit">上限</text>
              <text class="cell cell-limit">下限</text>
            </view>
            <view v-for="(item, index) in viewData.contents" :key="`${item.md003}-${index}`" class="sheet-row">
              <text class="cell cell-code">{{ showText(item.md003) }}</text>
              <text class="cell cell-name">{{ showText(item.mb002) }}</text>
              <text class="cell cell-spec">{{ showText(item.spec) }}{{ item.unit || '' }}</text>
              <text class="cell cell-limit">{{ showText(item.upperLimit) }}{{ item.limitUnit || '' }}</text>
              <text class="cell cell-limit">{{ showText(item.lowerLimit) }}{{ item.limitUnit || '' }}</text>
            </view>
          </view>
        </scroll-view>
      </view>

      <view class="card">
        <view class="card-title">产能标准</view>
        <view v-if="!viewData.productivity.length" class="section-empty">暂无数据</view>
        <scroll-view v-else scroll-x class="table-scroll">
          <table class="cap-table">
            <thead>
              <tr>
                <th class="cell-name">品名</th>
                <th class="cell-code">品号</th>
                <th class="cell-type">类型</th>
                <th class="cell-section">工段</th>
                <th class="cell-num">标准人数</th>
                <th class="cell-num">标准产能</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in viewData.productivity" :key="item.key">
                <td v-if="item.identitySpan" class="cell-name" :rowspan="item.identitySpan">{{ item.name }}</td>
                <td v-if="item.identitySpan" class="cell-code" :rowspan="item.identitySpan">{{ item.code }}</td>
                <td v-if="item.identitySpan" class="cell-type" :rowspan="item.identitySpan">{{ item.type }}</td>
                <td class="cell-section">{{ item.section }}</td>
                <td class="cell-num">{{ item.nums }}</td>
                <td v-if="item.productivitySpan" class="cell-num" :rowspan="item.productivitySpan">{{ item.productivity }}</td>
              </tr>
            </tbody>
          </table>
        </scroll-view>
      </view>

      <view class="card">
        <view class="card-title">BOM结构</view>
        <view v-if="!viewData.bomRows.length" class="section-empty">暂无数据</view>
        <scroll-view v-else scroll-x class="table-scroll">
          <table class="bom-table">
            <thead>
              <tr>
                <th v-for="level in bomLevelCount" :key="level">{{ level }}级</th>
                <th>物料类型</th>
                <th>物料规格</th>
                <th>组成用量</th>
                <th>底数</th>
                <th>类别</th>
                <th>损耗</th>
                <th>工段&工位</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in viewData.bomRows" :key="item.key">
                <template v-for="(level, levelIndex) in item.levels" :key="`${item.key}-${levelIndex}`">
                  <td v-if="level.span" class="bom-level" :rowspan="level.span">
                    <text v-if="level.code" class="bom-level-code">{{ level.code }}</text>
                    <text v-if="level.name && level.name !== '-'" class="bom-level-name">{{ level.name }}</text>
                  </td>
                </template>
                <td>{{ item.md017 }}</td>
                <td>{{ item.mb003 }}</td>
                <td>{{ item.md006 }}</td>
                <td>{{ item.md007 }}</td>
                <td>{{ item.mb005 }}</td>
                <td>{{ item.md008 }}</td>
                <td class="bom-section">{{ item.section }}</td>
              </tr>
            </tbody>
          </table>
        </scroll-view>
      </view>

      <view class="card">
        <view class="card-title">设备类型</view>
        <view v-if="!viewData.equipments.length" class="section-empty">暂无数据</view>
        <view v-else class="sheet sheet-equipment">
          <view class="sheet-row sheet-head">
            <text class="cell cell-name">设备类型</text>
            <text class="cell cell-num">用量</text>
          </view>
          <view v-for="(item, index) in viewData.equipments" :key="`${item.id}-${index}`" class="sheet-row">
            <text class="cell cell-name">{{ showText(item.label) }}</text>
            <text class="cell cell-num">{{ showText(item.dosage) }}</text>
          </view>
        </view>
      </view>

      <view class="card">
        <view class="card-title">工艺步骤</view>
        <scroll-view scroll-x class="table-scroll">
          <view class="sheet sheet-step">
            <view class="sheet-row sheet-head">
              <text class="cell cell-no">序号</text>
              <text class="cell cell-step">步骤</text>
              <text class="cell cell-imgs">图示</text>
              <text class="cell cell-desc">标准工艺操作要求</text>
            </view>
            <view v-for="item in viewData.steps" :key="item.key" class="sheet-row sheet-row-top">
              <text class="cell cell-no">{{ item.no }}</text>
              <text class="cell cell-step">{{ item.step }}</text>
              <view class="cell cell-imgs">
                <view v-if="item.images.length" class="img-list">
                  <image
                    v-for="(img, imgIndex) in item.images"
                    :key="`${item.key}-${imgIndex}`"
                    class="step-img"
                    :src="img"
                    mode="aspectFill"
                    @click="previewImages(item.images, img)"
                  />
                </view>
                <text v-else>N/A</text>
              </view>
              <view class="cell cell-desc">
                <text
                  v-for="(part, partIndex) in item.parts"
                  :key="`${item.key}-p-${partIndex}`"
                  :class="{ 'desc-highlight': part.highlight }"
                >
                  {{ part.text }}
                </text>
              </view>
            </view>
          </view>
        </scroll-view>
      </view>

      <view class="card">
        <view class="card-title">变更记录</view>
        <view v-if="!viewData.changes.length" class="section-empty">暂无数据</view>
        <scroll-view v-else scroll-x class="table-scroll">
          <view class="sheet sheet-change">
            <view class="sheet-row sheet-head">
              <text class="cell cell-version">版次</text>
              <text class="cell cell-change">变更前</text>
              <text class="cell cell-change">变更后</text>
              <text class="cell cell-date">生效日期</text>
            </view>
            <view v-for="(item, index) in viewData.changes" :key="`${item.version}-${index}`" class="sheet-row sheet-row-top">
              <text class="cell cell-version">{{ showText(item.version) }}</text>
              <text class="cell cell-change">{{ showText(item.before) }}</text>
              <text class="cell cell-change">{{ showText(item.after) }}</text>
              <text class="cell cell-date">{{ showText(item.effectiveDate) }}</text>
            </view>
          </view>
        </scroll-view>
      </view>
    </template>
  </view>
</template>

<style lang="scss" scoped>
.page {
  min-height: 100%;
  padding: 20rpx 24rpx 40rpx;
  background: #f3f5f8;
  color: #303133;
}

.state-tip,
.section-empty {
  padding: 48rpx 0;
  text-align: center;
  color: #909399;
  font-size: 26rpx;
}

.card {
  margin-bottom: 16rpx;
  padding: 20rpx;
  border-radius: 12rpx;
  background: #ffffff;
}

.card-title {
  margin-bottom: 16rpx;
  font-size: 30rpx;
  font-weight: 700;
  color: #1f2a37;
}

.card-title-sub {
  font-size: 26rpx;
  font-weight: 600;
  color: #1d4ed8;
}

.info-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx 24rpx;
}

.info-item {
  width: calc(33.33% - 16rpx);
  min-width: 220rpx;
}

.info-label {
  display: block;
  margin-bottom: 6rpx;
  font-size: 22rpx;
  color: #909399;
}

.info-value {
  display: block;
  font-size: 28rpx;
  font-weight: 600;
  line-height: 1.4;
  word-break: break-all;
}

.table-scroll {
  width: 100%;
}

.sheet {
  display: inline-block;
  min-width: 100%;
  border: 1rpx solid #e5e7eb;
  border-bottom: none;
}

.sheet-row {
  display: flex;
  align-items: stretch;
  border-bottom: 1rpx solid #e5e7eb;
  background: #ffffff;
}

.sheet-row-top {
  align-items: flex-start;
}

.sheet-head {
  background: #f5f7fa;
  font-weight: 600;
}

.cell {
  flex-shrink: 0;
  box-sizing: border-box;
  padding: 14rpx 12rpx;
  border-right: 1rpx solid #e5e7eb;
  font-size: 24rpx;
  line-height: 1.45;
  word-break: break-all;
}

.cell:last-child {
  border-right: none;
}

.cell-code {
  width: 180rpx;
}

.cell-name {
  width: 280rpx;
}

.cell-spec,
.cell-section,
.cell-change {
  width: 240rpx;
}

.cell-limit,
.cell-type,
.cell-num,
.cell-version,
.cell-date,
.cell-no {
  width: 140rpx;
  text-align: center;
}

.cell-step {
  width: 200rpx;
  text-align: center;
}

.cell-imgs {
  width: 360rpx;
}

.cell-desc {
  width: 640rpx;
}

.cap-table {
  width: 100%;
  min-width: 980rpx;
  border-collapse: collapse;
  background: #ffffff;
}

.cap-table th,
.cap-table td {
  padding: 14rpx 12rpx;
  border: 1rpx solid #e5e7eb;
  font-size: 24rpx;
  line-height: 1.45;
  text-align: center;
  vertical-align: middle;
  word-break: break-all;
}

.cap-table th {
  background: #f5f7fa;
  font-weight: 600;
}

.cap-table .cell-name {
  width: 280rpx;
  text-align: left;
}

.cap-table .cell-code {
  width: 180rpx;
}

.bom-table {
  width: 100%;
  min-width: 1680rpx;
  border-collapse: collapse;
  background: #ffffff;
}

.bom-table th,
.bom-table td {
  padding: 14rpx 12rpx;
  border: 1rpx solid #e5e7eb;
  font-size: 24rpx;
  line-height: 1.45;
  text-align: center;
  vertical-align: middle;
  word-break: break-all;
}

.bom-table th {
  background: #f5f7fa;
  font-weight: 600;
}

.bom-table .bom-level {
  min-width: 220rpx;
  background: #f8fafc;
}

.bom-level-code,
.bom-level-name {
  display: block;
}

.bom-level-code {
  font-weight: 700;
}

.bom-level-name {
  margin-top: 4rpx;
  color: #606266;
  font-size: 22rpx;
}

.bom-table .bom-section {
  min-width: 220rpx;
  text-align: left;
}

.sheet-equipment {
  display: block;
}

.sheet-equipment .cell-name {
  flex: 1;
  width: auto;
}

.img-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}

.step-img {
  width: 140rpx;
  height: 140rpx;
  border-radius: 8rpx;
  background: #f5f7fa;
}

.desc-highlight {
  color: #b91c1c;
  font-weight: 700;
}
</style>
