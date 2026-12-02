<script setup lang="ts">
import type {ApiResult} from '@/types/common/apiResult'
import type {Options} from '@/types/common/options'
import type {Stability, StabilityColItem, StabilityRecordGroup, StabilityTestItem,} from '@/types/rd/stability'
import {onLoad, onShow, onUnload} from '@dcloudio/uni-app'
import {useGlobalToast} from '@/composables/useGlobalToast'
import {
  calcStabilityNextDate,
  consolidateGroupsColumnMeta,
  fillAllGroupsColumnOk,
  findPrevFilledColIndexes,
  getCellValue,
  getGroupColumnRecordMeta,
  parseJsonArray,
  selectDefaultColIndex,
  setGroupCellValue,
} from '@/utils/rd/stabilityRecord'
import {buildStabilityTables, resolveDefaultTemplateKey,} from '@/utils/rd/stabilityTemplate'
import http from '@/utils/request'
import {navTo} from '@/utils/tools'

definePage({
  name: 'rdStabilityRecord',
  style: {
    navigationBarTitleText: '稳定性记录',
  },
})

type RecordTab = 'base' | 'circulate' | 'imgs'

interface FlatRow {
  groupIndex: number
  itemIndex: number
  template: string
  period: string
  label: string
  rowSpan: number
}

interface SpanMethodParams {
  row: FlatRow
  column: unknown
  rowIndex: number
  columnIndex: number
}

const toast = useGlobalToast()
const btnLoading = ref(false)
const pageLoading = ref(false)
const showColPicker = ref(false)
const currentTab = ref<RecordTab>('base')
const stabilityId = ref<number | null>(null)
const productName = ref('')
const labNo = ref('')
const startTime = ref('')
const ph = ref('')
const viscosityHardness = ref('')

const colArray = reactive<StabilityColItem[]>([])
const recordArray = reactive<StabilityRecordGroup[]>([])
const cycleColArray = reactive<StabilityColItem[]>([])
const cycleRecordArray = reactive<StabilityRecordGroup[]>([])
/** 与 PC ImageUpload 对齐：逗号分隔 URL */
const imgs = ref('')

const selectedBaseColIndex = ref<number | null>(null)
const selectedCycleColIndex = ref<number | null>(null)

const isCycleTab = computed(() => currentTab.value === 'circulate')

const activeColArray = computed(() =>
  isCycleTab.value ? cycleColArray : colArray,
)

const selectedColIndex = computed({
  get: () => (isCycleTab.value ? selectedCycleColIndex.value : selectedBaseColIndex.value),
  set: (value: number | null) => {
    if (isCycleTab.value)
      selectedCycleColIndex.value = value
    else
      selectedBaseColIndex.value = value
  },
})

const colPickerTitle = computed(() =>
  isCycleTab.value ? '选择循环周期' : '选择检测日期',
)

const colOptions = computed<Options[]>(() =>
  activeColArray.value.map((c, index) => ({
    label: c.label || (`col-${index + 1}`),
    value: index,
  })),
)

const baseSelectedColLabel = computed(() => {
  if (selectedBaseColIndex.value === null)
    return ''
  return colArray[selectedBaseColIndex.value]?.label || ''
})

const cycleSelectedColLabel = computed(() => {
  if (selectedCycleColIndex.value === null)
    return ''
  return cycleColArray[selectedCycleColIndex.value]?.label || ''
})

const basePrevColIndexes = computed(() =>
  findPrevFilledColIndexes(recordArray, selectedBaseColIndex.value, 2),
)

const cyclePrevColIndexes = computed(() =>
  findPrevFilledColIndexes(cycleRecordArray, selectedCycleColIndex.value, 2),
)

const getPrevColLabel = (cols: StabilityColItem[], colIndex: number, isLatestPrev: boolean) => {
  const label = cols[colIndex]?.label || `col-${colIndex + 1}`
  return isLatestPrev ? `上次(${label})` : `前次(${label})`
}

const selectedColPickerValue = computed({
  get: () => (selectedColIndex.value === null ? '' : selectedColIndex.value),
  set: (value: string | number) => {
    if (value === '' || value === null || value === undefined) {
      selectedColIndex.value = null
      return
    }
    selectedColIndex.value = Number(value)
  },
})

const buildTableData = (groups: StabilityRecordGroup[]): FlatRow[] => {
  const rows: FlatRow[] = []
  groups.forEach((group, groupIndex) => {
    const items = group.array || []
    const rowSpan = items.length || 1
    items.forEach((item, itemIndex) => {
      rows.push({
        groupIndex,
        itemIndex,
        template: group.template || '',
        period: group.period || '',
        label: item.label || '',
        rowSpan: itemIndex === 0 ? rowSpan : 0,
      })
    })
  })
  return rows
}

const baseTableData = computed(() => buildTableData(recordArray))
const cycleTableData = computed(() => buildTableData(cycleRecordArray))

const handleSpan = ({ row, columnIndex }: SpanMethodParams) => {
  // merge first two columns: template / period
  if (columnIndex === 0 || columnIndex === 1) {
    if (row.rowSpan > 0)
      return { rowspan: row.rowSpan, colspan: 1 }
    return { rowspan: 0, colspan: 0 }
  }
}

const getTestItemFrom = (
  groups: StabilityRecordGroup[],
  row: FlatRow,
): StabilityTestItem | null => {
  const group = groups[row.groupIndex]
  if (!group?.array)
    return null
  return group.array[row.itemIndex] || null
}

const getBaseCellValue = (row: FlatRow) =>
  getCellValue(getTestItemFrom(recordArray, row), selectedBaseColIndex.value)

const setBaseCellValue = (row: FlatRow, value: string | number) =>
  setGroupCellValue(recordArray[row.groupIndex], getTestItemFrom(recordArray, row), selectedBaseColIndex.value, value)

const getCycleCellValue = (row: FlatRow) =>
  getCellValue(getTestItemFrom(cycleRecordArray, row), selectedCycleColIndex.value)

const setCycleCellValue = (row: FlatRow, value: string | number) =>
  setGroupCellValue(cycleRecordArray[row.groupIndex], getTestItemFrom(cycleRecordArray, row), selectedCycleColIndex.value, value)

const getBasePrevCellValue = (row: FlatRow, colIndex: number) =>
  getCellValue(getTestItemFrom(recordArray, row), colIndex)

const getCyclePrevCellValue = (row: FlatRow, colIndex: number) =>
  getCellValue(getTestItemFrom(cycleRecordArray, row), colIndex)

const getColumnRecordMeta = (
  groups: StabilityRecordGroup[],
  colIndex: number | null,
) => {
  if (colIndex === null)
    return { recordUser: '', recordTime: '' }

  for (const group of groups) {
    const meta = getGroupColumnRecordMeta(group, colIndex)
    if (meta.recordUser || meta.recordTime)
      return meta
  }
  return { recordUser: '', recordTime: '' }
}

const baseColumnRecordMeta = computed(() =>
  getColumnRecordMeta(recordArray, selectedBaseColIndex.value),
)

const cycleColumnRecordMeta = computed(() =>
  getColumnRecordMeta(cycleRecordArray, selectedCycleColIndex.value),
)

const fillSelectedColumnOk = () => {
  if (isCycleTab.value) {
    if (selectedCycleColIndex.value === null) {
      toast.warning('请先选择要填写的循环周期列')
      return
    }
    fillAllGroupsColumnOk(cycleRecordArray, selectedCycleColIndex.value, cycleSelectedColLabel.value)
    return
  }
  if (selectedBaseColIndex.value === null) {
    toast.warning('请先选择要填写的检测日期列')
    return
  }
  fillAllGroupsColumnOk(recordArray, selectedBaseColIndex.value, baseSelectedColLabel.value)
}

const loadDetail = async (id: number) => {
  pageLoading.value = true
  try {
    const res = await http.get(`/rd/stability/${id}`) as ApiResult<Stability>
    if (res.code !== 200 || !res.data) {
      toast.error(res.msg || '加载失败')
      return
    }
    stabilityId.value = res.data.id ?? id
    productName.value = res.data.productName || ''
    labNo.value = res.data.labNo || ''
    startTime.value = res.data.startTime || ''
    ph.value = res.data.ph || ''
    viscosityHardness.value = res.data.viscosityHardness || ''

    colArray.length = 0
    colArray.push(...parseJsonArray<StabilityColItem>(res.data.colArray))

    recordArray.length = 0
    recordArray.push(...parseJsonArray<StabilityRecordGroup>(res.data.recordArray))

    cycleColArray.length = 0
    cycleColArray.push(...parseJsonArray<StabilityColItem>(res.data.cycleColArray))

    cycleRecordArray.length = 0
    cycleRecordArray.push(...parseJsonArray<StabilityRecordGroup>(res.data.cycleRecordArray))

    imgs.value = res.data.imgs || ''

    if (!recordArray.length) {
      const built = buildStabilityTables(resolveDefaultTemplateKey(res.data.customerName))
      colArray.length = 0
      colArray.push(...built.colArray)
      recordArray.length = 0
      recordArray.push(...built.recordArray)
      cycleColArray.length = 0
      cycleColArray.push(...built.cycleColArray)
      cycleRecordArray.length = 0
      cycleRecordArray.push(...built.cycleRecordArray)
      if (stabilityId.value) {
        await http.put('/rd/stability', {
          id: stabilityId.value,
          colArray: JSON.stringify(colArray),
          recordArray: JSON.stringify(recordArray),
          cycleColArray: JSON.stringify(cycleColArray),
          cycleRecordArray: JSON.stringify(cycleRecordArray),
        })
      }
    }

    if (colArray.length && recordArray.length) {
      consolidateGroupsColumnMeta(recordArray, colArray.length)
      selectedBaseColIndex.value = selectDefaultColIndex(recordArray, colArray.length)
    }
    else {
      selectedBaseColIndex.value = null
    }

    if (cycleColArray.length && cycleRecordArray.length) {
      consolidateGroupsColumnMeta(cycleRecordArray, cycleColArray.length)
      selectedCycleColIndex.value = selectDefaultColIndex(cycleRecordArray, cycleColArray.length)
    }
    else {
      selectedCycleColIndex.value = null
    }

  }
  finally {
    pageLoading.value = false
  }
}

const openSetup = () => {
  if (!stabilityId.value) {
    toast.error('记录ID缺失')
    return
  }
  navTo(`/pagesRd/stability/setup?id=${stabilityId.value}`)
}

const openSave = () => {
  if (!stabilityId.value) {
    toast.error('记录ID缺失')
    return
  }
  navTo(`/pagesRd/stability/save?id=${stabilityId.value}`)
}

const submit = async () => {
  if (!stabilityId.value) {
    toast.error('记录ID缺失')
    return
  }

  if (currentTab.value === 'base') {
    if (selectedBaseColIndex.value === null) {
      toast.warning('请先选择要填写的检测日期列')
      return
    }
    if (!recordArray.length) {
      toast.warning('暂无基础测试数据，请先初始化配置')
      return
    }
  }
  else if (currentTab.value === 'circulate') {
    if (selectedCycleColIndex.value === null) {
      toast.warning('请先选择要填写的循环周期列')
      return
    }
    if (!cycleRecordArray.length) {
      toast.warning('暂无循环测试数据，请先初始化配置')
      return
    }
  }

  try {
    btnLoading.value = true
    const nextDate = calcStabilityNextDate(colArray, startTime.value, recordArray)
    const updateBody: Record<string, unknown> = {
      id: stabilityId.value,
      recordArray: JSON.stringify(recordArray),
      cycleRecordArray: JSON.stringify(cycleRecordArray),
      imgs: imgs.value || '',
    }
    if (nextDate) {
      updateBody.nextDate = nextDate
    }
    else {
      updateBody.params = { clearNextDate: true }
    }

    const res = await http.put('/rd/stability', updateBody) as ApiResult<unknown>
    if (res.code === 200) {
      toast.success('保存成功')
      uni.$emit('refreshRdStability')
      setTimeout(() => uni.navigateBack(), 500)
    }
    else {
      toast.error(res.msg || '保存失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

const refreshDetail = async () => {
  if (!stabilityId.value)
    return
  await loadDetail(stabilityId.value)
}

onLoad(async (options) => {
  const id = Number(options?.id)
  if (!id) {
    toast.error('记录ID缺失')
    return
  }
  uni.$on('refreshRdStabilityRecord', refreshDetail)
  await loadDetail(id)
})

onShow(() => {
  // 选图/拍照返回也会触发 onShow，不能在这里 loadDetail，否则会冲掉未保存附件
  showColPicker.value = false
})

onUnload(() => {
  uni.$off('refreshRdStabilityRecord', refreshDetail)
})
</script>

<template>
  <view class="page-rd-stability-record">
    <view class="meta">
      <view class="meta-left">
        <text v-if="productName">
          产品: {{ productName }}
        </text>
        <text v-if="labNo">
          实验室编码: {{ labNo }}
        </text>
      </view>
      <view class="meta-right">
        <text>PH: {{ ph || '-' }}</text>
        <text>粘度/硬度: {{ viscosityHardness || '-' }}</text>
        <wd-button size="small" plain @click="openSave">
          编辑资料
        </wd-button>
      </view>
    </view>

    <view v-if="pageLoading" class="empty">
      加载中...
    </view>

    <wd-tabs v-else v-model="currentTab">
      <wd-tab title="基础测试" name="base">
        <view class="toolbar">
          <view class="col-picker">
            <wd-cell
              title="选择检测日期"
              :value="baseSelectedColLabel || '请选择'"
              is-link
              @click="showColPicker = true"
            />
          </view>
          <view class="toolbar-actions">
            <wd-button size="small" plain @click="openSetup">
              手动调整
            </wd-button>
            <wd-button size="small" plain :disabled="selectedBaseColIndex === null" @click="fillSelectedColumnOk">
              本列全部OK
            </wd-button>
            <wd-button size="small" type="primary" :loading="btnLoading" @click="submit">
              保存
            </wd-button>
          </view>
        </view>
        <text class="hint">
          检测项目后为最近两次填写参考，没有则只显示当前列；每次只可编辑当前选中的日期列
        </text>
        <view v-if="!recordArray.length" class="empty">
          <text>暂无基础测试数据，请先初始化配置</text>
          <view class="empty-action">
            <wd-button size="small" type="primary" @click="openSetup">
              去初始化
            </wd-button>
          </view>
        </view>
        <template v-else>
          <wd-table
            :key="`base-${basePrevColIndexes.join('-') || 'none'}`"
            :data="baseTableData"
            :span-method="handleSpan"
            :height="520"
            :row-height="32"
            class="record-table"
          >
            <wd-table-column prop="template" label="温度" align="center" :width="140" />
            <wd-table-column prop="period" label="检测周期" align="center" :width="120" />
            <wd-table-column prop="label" label="检测项目" align="center" :width="140" />
            <wd-table-column
              v-for="(prevIndex, prevOrder) in basePrevColIndexes"
              :key="`base-prev-${prevIndex}`"
              :prop="`prev-${prevIndex}`"
              :label="getPrevColLabel(colArray, prevIndex, prevOrder === basePrevColIndexes.length - 1)"
              align="center"
              :width="140"
            >
              <template #value="{ row }">
                <text class="prev-cell">{{ getBasePrevCellValue(row, prevIndex) || '-' }}</text>
              </template>
            </wd-table-column>
            <wd-table-column prop="value" :label="baseSelectedColLabel || '当次结果'" :width="220">
              <template #value="{ row }">
                <view class="cell-editor">
                  <wd-input
                    :model-value="getBaseCellValue(row)"
                    :disabled="selectedBaseColIndex === null"
                    compact
                    clearable
                    @update:model-value="setBaseCellValue(row, $event)"
                  />
                </view>
              </template>
            </wd-table-column>
          </wd-table>
          <view
            v-if="baseColumnRecordMeta.recordUser || baseColumnRecordMeta.recordTime"
            class="record-meta"
          >
            <text v-if="baseColumnRecordMeta.recordUser">
              填写人: {{ baseColumnRecordMeta.recordUser }}
            </text>
            <text v-if="baseColumnRecordMeta.recordTime">
              填写时间: {{ baseColumnRecordMeta.recordTime }}
            </text>
          </view>
        </template>
      </wd-tab>

      <wd-tab title="循环测试" name="circulate">
        <view class="toolbar">
          <view class="col-picker">
            <wd-cell
              title="选择循环周期"
              :value="cycleSelectedColLabel || '请选择'"
              is-link
              @click="showColPicker = true"
            />
          </view>
          <view class="toolbar-actions">
            <wd-button size="small" plain @click="openSetup">
              手动调整
            </wd-button>
            <wd-button size="small" plain :disabled="selectedCycleColIndex === null" @click="fillSelectedColumnOk">
              本列全部OK
            </wd-button>
            <wd-button size="small" type="primary" :loading="btnLoading" @click="submit">
              保存
            </wd-button>
          </view>
        </view>
        <text class="hint">
          检测项目后为最近两次填写参考，没有则只显示当前列；每次只可编辑当前选中的循环周期列
        </text>
        <view v-if="!cycleRecordArray.length" class="empty">
          <text>暂无循环测试数据，请先初始化配置</text>
          <view class="empty-action">
            <wd-button size="small" type="primary" @click="openSetup">
              去初始化
            </wd-button>
          </view>
        </view>
        <template v-else>
          <wd-table
            :key="`cycle-${cyclePrevColIndexes.join('-') || 'none'}`"
            :data="cycleTableData"
            :span-method="handleSpan"
            :height="520"
            :row-height="32"
            class="record-table"
          >
            <wd-table-column prop="template" label="温度" align="center" :width="140" />
            <wd-table-column prop="period" label="检测周期" align="center" :width="120" />
            <wd-table-column prop="label" label="检测项目" align="center" :width="140" />
            <wd-table-column
              v-for="(prevIndex, prevOrder) in cyclePrevColIndexes"
              :key="`cycle-prev-${prevIndex}`"
              :prop="`prev-${prevIndex}`"
              :label="getPrevColLabel(cycleColArray, prevIndex, prevOrder === cyclePrevColIndexes.length - 1)"
              align="center"
              :width="140"
            >
              <template #value="{ row }">
                <text class="prev-cell">{{ getCyclePrevCellValue(row, prevIndex) || '-' }}</text>
              </template>
            </wd-table-column>
            <wd-table-column prop="value" :label="cycleSelectedColLabel || '当次结果'" :width="220">
              <template #value="{ row }">
                <view class="cell-editor">
                  <wd-input
                    :model-value="getCycleCellValue(row)"
                    :disabled="selectedCycleColIndex === null"
                    compact
                    clearable
                    @update:model-value="setCycleCellValue(row, $event)"
                  />
                </view>
              </template>
            </wd-table-column>
          </wd-table>
          <view
            v-if="cycleColumnRecordMeta.recordUser || cycleColumnRecordMeta.recordTime"
            class="record-meta"
          >
            <text v-if="cycleColumnRecordMeta.recordUser">
              填写人: {{ cycleColumnRecordMeta.recordUser }}
            </text>
            <text v-if="cycleColumnRecordMeta.recordTime">
              填写时间: {{ cycleColumnRecordMeta.recordTime }}
            </text>
          </view>
        </template>
      </wd-tab>

      <wd-tab title="异常图片" name="imgs">
        <view class="toolbar toolbar-files">
          <wd-button size="small" type="primary" :loading="btnLoading" @click="submit">
            保存
          </wd-button>
        </view>
        <view class="files-panel">
          <ImageUpload v-model="imgs" />
        </view>
      </wd-tab>
    </wd-tabs>

    <wd-select-picker
      v-model="selectedColPickerValue"
      v-model:visible="showColPicker"
      type="radio"
      :title="colPickerTitle"
      :columns="colOptions"
    />
  </view>
</template>

<style scoped lang="scss">
.page-rd-stability-record {
  padding: 12px 12px 24px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: stretch;
  margin: 8px 0;
}

.toolbar-files {
  justify-content: flex-end;
}

.col-picker {
  flex: 1;
  min-width: 240px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
}

.toolbar-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
}

.meta {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
  color: var(--wot-text-secondary, #666);
  font-size: 13px;
}

.meta-left,
.meta-right {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.hint {
  display: block;
  margin-bottom: 8px;
  color: var(--wot-color-theme, #4d80f0);
  font-size: 13px;
}

.empty {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;
  padding: 40px 12px;
  text-align: center;
  color: var(--wot-text-secondary, #999);
}

.empty-action {
  margin-top: 4px;
}

.record-table {
  --wot-table-cell-padding: 2px 8px;
  --wot-table-cell-font-size: 12px;
  --wot-table-cell-line-height: 18px;
}

.cell-editor {
  padding: 0;
}

.prev-cell {
  color: var(--wot-text-secondary, #666);
  font-size: 12px;
}

.record-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 12px;
  padding: 12px;
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
  color: var(--wot-text-secondary, #999);
  font-size: 12px;
}

.files-panel {
  padding: 12px;
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
}
</style>
