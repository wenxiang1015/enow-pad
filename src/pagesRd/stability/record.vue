<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type {
  Stability,
  StabilityColItem,
  StabilityRecordGroup,
  StabilityTestItem,
} from '@/types/rd/stability'
import { onLoad } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'
import {
  fillAllGroupsColumnOk,
  getCellRecordTime,
  getCellRecordUser,
  getCellValue,
  parseJsonArray,
  setCellValue,
} from '@/utils/rd/stabilityRecord'

definePage({
  name: 'rdStabilityRecord',
  style: {
    navigationBarTitleText: '基础测试',
  },
})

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
const stabilityId = ref<number | null>(null)
const productName = ref('')
const labNo = ref('')
const colArray = reactive<StabilityColItem[]>([])
const recordArray = reactive<StabilityRecordGroup[]>([])
const selectedColIndex = ref<number | null>(null)

const colOptions = computed<Options[]>(() =>
  colArray.map((c, index) => ({
    label: c.label || ('col-' + (index + 1)),
    value: index,
  })),
)

const selectedColLabel = computed(() => {
  if (selectedColIndex.value === null)
    return ''
  return colArray[selectedColIndex.value]?.label || ''
})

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

const tableData = computed<FlatRow[]>(() => {
  const rows: FlatRow[] = []
  recordArray.forEach((group, groupIndex) => {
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
})

const handleSpan = ({ row, columnIndex }: SpanMethodParams) => {
  // merge first two columns: template / period
  if (columnIndex === 0 || columnIndex === 1) {
    if (row.rowSpan > 0)
      return { rowspan: row.rowSpan, colspan: 1 }
    return { rowspan: 0, colspan: 0 }
  }
}

const getTestItem = (row: FlatRow): StabilityTestItem | null => {
  const group = recordArray[row.groupIndex]
  if (!group?.array)
    return null
  return group.array[row.itemIndex] || null
}

const getCellValueForRow = (row: FlatRow) =>
  getCellValue(getTestItem(row), selectedColIndex.value)

const getCellRecordUserForRow = (row: FlatRow) =>
  getCellRecordUser(getTestItem(row), selectedColIndex.value)

const getCellRecordTimeForRow = (row: FlatRow) =>
  getCellRecordTime(getTestItem(row), selectedColIndex.value)

const setCellValueForRow = (row: FlatRow, value: string | number) =>
  setCellValue(getTestItem(row), selectedColIndex.value, value)

const fillSelectedColumnOk = () => {
  if (selectedColIndex.value === null) {
    toast.warning('请先选择要填写的检测日期列')
    return
  }
  fillAllGroupsColumnOk(recordArray, selectedColIndex.value)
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

    colArray.length = 0
    colArray.push(...parseJsonArray<StabilityColItem>(res.data.colArray))

    recordArray.length = 0
    recordArray.push(...parseJsonArray<StabilityRecordGroup>(res.data.recordArray))

    if (!colArray.length || !recordArray.length) {
      toast.warning('暂无基础测试数据，请先在后台初始化模板')
      selectedColIndex.value = null
      return
    }

    if (selectedColIndex.value === null || selectedColIndex.value >= colArray.length)
      selectedColIndex.value = 0
  }
  finally {
    pageLoading.value = false
  }
}

const submit = async () => {
  if (!stabilityId.value) {
    toast.error('记录ID缺失')
    return
  }
  if (selectedColIndex.value === null) {
    toast.warning('请先选择要填写的检测日期列')
    return
  }
  if (!recordArray.length) {
    toast.warning('暂无基础测试数据，请先在后台初始化模板')
    return
  }

  try {
    btnLoading.value = true
    const res = await http.put('/rd/stability', {
      id: stabilityId.value,
      recordArray: JSON.stringify(recordArray),
    }) as ApiResult<unknown>
    if (res.code === 200) {
      toast.success('保存成功')
      uni.$emit('refreshRdStability')
      setTimeout(() => uni.navigateBack(), 500)
    }
    else {
      toast.error(res.msg || '加载失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

onLoad(async (options) => {
  const id = Number(options?.id)
  if (!id) {
    toast.error('记录ID缺失')
    return
  }
  await loadDetail(id)
})
</script>

<template>
  <view class="page-rd-stability-record">
    <view class="toolbar">
      <view class="col-picker">
        <wd-cell
          title="选择检测日期"
          :value="selectedColLabel || '请选择'"
          is-link
          @click="showColPicker = true"
        />
      </view>
      <view class="toolbar-actions">
        <wd-button size="small" plain :disabled="selectedColIndex === null" @click="fillSelectedColumnOk">
          本列全部OK
        </wd-button>
        <wd-button size="small" type="primary" :loading="btnLoading" @click="submit">
          保存
        </wd-button>
      </view>
    </view>

    <view class="meta">
      <text v-if="productName">产品: {{ productName }}</text>
      <text v-if="labNo">实验室编码: {{ labNo }}</text>
      <text class="hint">前三列仅展示，每次只可编辑当前选中的日期列</text>
    </view>

    <view v-if="pageLoading" class="empty">...</view>
    <view v-else-if="!recordArray.length" class="empty">
      暂无基础测试数据，请先在后台初始化模板
    </view>
    <AppTable
      v-else
      :data="tableData"
      :span-method="handleSpan"
      :height="560"
    >
      <wd-table-column prop="template" label="温度" align="center" :width="140" />
      <wd-table-column prop="period" label="检测周期" align="center" :width="120" />
      <wd-table-column prop="label" label="检测项目" align="center" :width="140" />
      <wd-table-column prop="value" :label="selectedColLabel || '当次结果'" :width="220">
        <template #value="{ row }">
          <view class="cell-editor">
            <wd-input
              :model-value="getCellValueForRow(row)"
              :disabled="selectedColIndex === null"
              clearable
              @update:model-value="setCellValueForRow(row, $event)"
            />
            <view
              v-if="getCellRecordUserForRow(row) || getCellRecordTimeForRow(row)"
              class="cell-meta"
            >
              <text v-if="getCellRecordUserForRow(row)">
                &#22635;&#20889;&#20154;: {{ getCellRecordUserForRow(row) }}
              </text>
              <text v-if="getCellRecordTimeForRow(row)">
                &#22635;&#20889;&#26102;&#38388;: {{ getCellRecordTimeForRow(row) }}
              </text>
            </view>
          </view>
        </template>
      </wd-table-column>
    </AppTable>

    <wd-select-picker
      v-model="selectedColPickerValue"
      v-model:visible="showColPicker"
      type="radio"
      title="选择检测日期"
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
  margin-bottom: 8px;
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
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
  color: var(--wot-text-secondary, #666);
  font-size: 13px;
}

.hint {
  color: var(--wot-color-theme, #4d80f0);
}

.empty {
  padding: 40px 12px;
  text-align: center;
  color: var(--wot-text-secondary, #999);
}

.cell-editor {
  padding: 4px 0;
}

.cell-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 4px;
  color: var(--wot-text-secondary, #999);
  font-size: 12px;
  text-align: left;
}
</style>
