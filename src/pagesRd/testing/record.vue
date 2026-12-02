<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { SimpleFileItem } from '@/types/common/simpleFileItem'
import type {
  QcMaterialTestBcItem,
  QcMaterialTestColItem,
  QcMaterialTestContentItem,
  QcMaterialTesting,
  QcMaterialTestTmRow,
  QcMaterialTestXrxGroup,
  QcMaterialTestXrxObsItem,
  QcMaterialTestXrxText,
} from '@/types/qc/materialTesting'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { computed, reactive, ref } from 'vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import MaterialTestBaseInfo from '@/pagesQc/components/MaterialTestBaseInfo.vue'
import QcPanel from '@/pagesQc/components/QcPanel.vue'
import {
  calcMaterialTestingNextDate,
  clearColumnMetaIfEmpty,
  columnHasValueTm,
  columnHasValueXrx,
  fillTmColumnOk,
  fillXrxColumnOk,
  findNextUnoperatedColIndex,
  findPrevOperatedColIndex,
  getColumnRecordMeta,
  syncColumnMeta,
} from '@/utils/qc/materialTestingRecord'
import http, { forceHideLoading } from '@/utils/request'
import { getDictLabel, getDictOptions } from '@/utils/tools'

definePage({
  name: 'qcMaterialTestingRecord',
  style: {
    navigationBarTitleText: '测试记录',
  },
})

const BASE_OBS_CODES = ['wg', 'color', 'odor', 'texture']
const TYPE_TITLE_MAP: Record<string, string> = {
  xrx: '包材相容性记录',
  tm: '包装涂抹记录',
}

interface FlatRow {
  groupIndex: number
  itemIndex: number
  project: string
  method: string
  standard: string
  label: string
  rowSpan: number
}

interface SpanMethodParams {
  row: FlatRow
  columnIndex: number
}

const toast = useGlobalToast()
const btnLoading = ref(false)
const pageLoading = ref(false)
const showColPicker = ref(false)
const showStagePicker = ref(false)
const showConclusionPicker = ref(false)
const form = reactive<QcMaterialTesting>({})
/** 与 PC ImageUpload 对齐：逗号分隔 URL */
const imgsList = ref('')
const bcpArray = reactive<QcMaterialTestContentItem[]>([])
const bcArray = reactive<QcMaterialTestBcItem[]>([])
const colArray = reactive<QcMaterialTestColItem[]>([])
const dataArray = reactive<QcMaterialTestXrxGroup[]>([])
const tmDataArray = reactive<QcMaterialTestTmRow[]>([])
const selectedColIndex = ref<number | null>(null)

const stageOptions: Options[] = [
  { value: '0', label: '进行中' },
  { value: '1', label: '已完成' },
  { value: '2', label: '暂停' },
]

const conclusionOptions: Options[] = (() => {
  const list = getDictOptions('qc_material_test_result') as { dictValue: string, dictLabel: string }[] | undefined
  if (!list?.length)
    return []
  return list.map(item => ({
    value: item.dictValue,
    label: item.dictLabel,
  }))
})()

const stageLabel = computed(() => {
  const hit = stageOptions.find(i => i.value === String(form.stage ?? '0'))
  return hit?.label || '进行中'
})

const conclusionLabel = computed(() => {
  if (!form.conclusion)
    return '请选择'
  return getDictLabel('qc_material_test_result', form.conclusion) || form.conclusion
})

const isXrx = computed(() => form.type === 'xrx')
const isTm = computed(() => form.type === 'tm')
const canEditResult = computed(() => isXrx.value || isTm.value)

const colOptions = computed<Options[]>(() =>
  colArray.map((c, index) => ({
    label: c.label || (`t${index}`),
    value: index,
  })),
)

const selectedColLabel = computed(() => {
  if (selectedColIndex.value === null)
    return ''
  return colArray[selectedColIndex.value]?.label || ''
})

const hasValueAtCol = (colIndex: number) =>
  isXrx.value
    ? columnHasValueXrx(dataArray, colIndex)
    : columnHasValueTm(tmDataArray, colIndex)

const prevColIndex = computed(() =>
  findPrevOperatedColIndex(colArray, selectedColIndex.value, hasValueAtCol),
)

const prevColLabel = computed(() => {
  if (prevColIndex.value === null)
    return ''
  return colArray[prevColIndex.value]?.label || ''
})

const columnRecordMeta = computed(() =>
  getColumnRecordMeta(colArray, selectedColIndex.value),
)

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

function parseJsonArray<T>(raw?: string | null): T[] {
  if (!raw)
    return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as T[] : []
  }
  catch {
    return []
  }
}

const parseTextPayload = (raw?: string | null): QcMaterialTestXrxText => {
  if (!raw)
    return {}
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed as QcMaterialTestXrxText : {}
  }
  catch {
    return {}
  }
}

const cellKey = (colIndex: number) => `c${colIndex}`

const getItemsByCodes = (group: QcMaterialTestXrxGroup, codes: string[]) =>
  (group.array || []).filter(z => codes.includes(String(z.code || '')))

const buildTableData = (codes: string[]): FlatRow[] => {
  const rows: FlatRow[] = []
  dataArray.forEach((group, groupIndex) => {
    const items = getItemsByCodes(group, codes)
    const rowSpan = items.length || 1
    items.forEach((item, itemIndex) => {
      rows.push({
        groupIndex,
        itemIndex,
        project: group.project || '',
        method: group.method || '',
        standard: group.standard || '',
        label: item.label || '',
        rowSpan: itemIndex === 0 ? rowSpan : 0,
      })
    })
  })
  return rows
}

const baseTableData = computed(() => buildTableData(BASE_OBS_CODES))

const handleSpan = ({ row, columnIndex }: SpanMethodParams) => {
  const spanCols = prevColIndex.value !== null
    ? [0, 1, 2, 6, 7]
    : [0, 1, 2, 5, 6]
  if (spanCols.includes(columnIndex)) {
    if (row.rowSpan > 0)
      return { rowspan: row.rowSpan, colspan: 1 }
    return { rowspan: 0, colspan: 0 }
  }
}

const getObsItem = (row: Record<string, any>, codes: string[]): QcMaterialTestXrxObsItem | null => {
  const group = dataArray[row.groupIndex]
  if (!group)
    return null
  return getItemsByCodes(group, codes)[row.itemIndex] || null
}

const getCellValue = (row: Record<string, any>) => {
  if (selectedColIndex.value === null)
    return ''
  const item = getObsItem(row, BASE_OBS_CODES)
  if (!item)
    return ''
  const value = item[cellKey(selectedColIndex.value)]
  if (value === undefined || value === null)
    return ''
  return Array.isArray(value) ? value.join(',') : String(value)
}

const setCellValue = (row: Record<string, any>, value: string | number) => {
  if (selectedColIndex.value === null)
    return
  const item = getObsItem(row, BASE_OBS_CODES)
  if (!item)
    return
  const key = cellKey(selectedColIndex.value)
  item[key] = value === undefined || value === null ? null : String(value)
  if (item[key])
    syncColumnMeta(colArray, selectedColIndex.value)
  else
    clearColumnMetaIfEmpty(colArray, selectedColIndex.value, columnHasValueXrx(dataArray, selectedColIndex.value))
}

const getTmCellValue = (row: Record<string, any>) => {
  if (selectedColIndex.value === null)
    return ''
  const value = row[cellKey(selectedColIndex.value)]
  if (value === undefined || value === null)
    return ''
  return String(value)
}

const setTmCellValue = (row: Record<string, any>, value: string | number) => {
  if (selectedColIndex.value === null)
    return
  const key = cellKey(selectedColIndex.value)
  row[key] = value === undefined || value === null ? null : String(value)
  if (row[key])
    syncColumnMeta(colArray, selectedColIndex.value)
  else
    clearColumnMetaIfEmpty(colArray, selectedColIndex.value, columnHasValueTm(tmDataArray, selectedColIndex.value))
}

const formatCellText = (value: unknown) => {
  if (value === undefined || value === null || value === '')
    return ''
  return Array.isArray(value) ? value.join(',') : String(value)
}

const getPrevCellValue = (row: Record<string, any>) => {
  if (prevColIndex.value === null)
    return ''
  const item = getObsItem(row, BASE_OBS_CODES)
  if (!item)
    return ''
  return formatCellText(item[cellKey(prevColIndex.value)])
}

const getTmPrevCellValue = (row: Record<string, any>) => {
  if (prevColIndex.value === null)
    return ''
  return formatCellText(row[cellKey(prevColIndex.value)])
}

/** 视频落库为对象数组（对齐 PC VideoUpload），ImageUpload 边界转成逗号 URL */
const videoListToString = (list: unknown): string => {
  if (!Array.isArray(list) || !list.length)
    return ''
  return list
    .map(item => String((item as SimpleFileItem)?.url || '').trim())
    .filter(Boolean)
    .join(',')
}

const stringToVideoList = (value: string): SimpleFileItem[] => {
  const text = String(value || '').trim()
  if (!text)
    return []
  return text
    .split(',')
    .map(url => url.trim())
    .filter(Boolean)
    .map((url, index) => ({
      name: url.split('/').pop() || `video-${index + 1}`,
      url,
    }))
}

const getMediaItem = (row: Record<string, any>, code: 'img' | 'video') => {
  const group = dataArray[row.groupIndex]
  if (!group)
    return null
  return getItemsByCodes(group, [code])[0] || null
}

const getImgValue = (row: Record<string, any>) => {
  if (selectedColIndex.value === null)
    return ''
  const item = getMediaItem(row, 'img')
  if (!item)
    return ''
  return item[cellKey(selectedColIndex.value)] || ''
}

const setImgValue = (row: Record<string, any>, value: string) => {
  if (selectedColIndex.value === null)
    return
  const item = getMediaItem(row, 'img')
  if (!item)
    return
  const key = cellKey(selectedColIndex.value)
  item[key] = value || ''
  if (item[key])
    syncColumnMeta(colArray, selectedColIndex.value)
  else
    clearColumnMetaIfEmpty(colArray, selectedColIndex.value, columnHasValueXrx(dataArray, selectedColIndex.value))
}

const getVideoValue = (row: Record<string, any>) => {
  if (selectedColIndex.value === null)
    return ''
  const item = getMediaItem(row, 'video')
  if (!item)
    return ''
  return videoListToString(item[cellKey(selectedColIndex.value)])
}

const setVideoValue = (row: Record<string, any>, value: string) => {
  if (selectedColIndex.value === null)
    return
  const item = getMediaItem(row, 'video')
  if (!item)
    return
  const key = cellKey(selectedColIndex.value)
  const prev = Array.isArray(item[key]) ? item[key] as SimpleFileItem[] : []
  const next = stringToVideoList(value)
  item[key] = next.map((file, index) => {
    const old = prev.find(i => i.url === file.url)
    return {
      name: old?.name || file.name || `video-${index + 1}`,
      url: file.url,
    }
  })
  if (item[key].length)
    syncColumnMeta(colArray, selectedColIndex.value)
  else
    clearColumnMetaIfEmpty(colArray, selectedColIndex.value, columnHasValueXrx(dataArray, selectedColIndex.value))
}

const getTmImgValue = (row: Record<string, any>) => row.img || ''

const setTmImgValue = (row: Record<string, any>, value: string) => {
  row.img = value || ''
}

const fillSelectedColumnOk = () => {
  if (selectedColIndex.value === null) {
    toast.warning('请先选择时间列')
    return
  }
  const colIndex = selectedColIndex.value
  if (isXrx.value) {
    fillXrxColumnOk(dataArray, colIndex, BASE_OBS_CODES)
    syncColumnMeta(colArray, colIndex)
    return
  }
  if (isTm.value) {
    fillTmColumnOk(tmDataArray, colIndex)
    syncColumnMeta(colArray, colIndex)
  }
}

const initSelectedCol = () => {
  if (!colArray.length) {
    selectedColIndex.value = null
    return
  }
  const hasValueAtCol = (colIndex: number) =>
    isXrx.value
      ? columnHasValueXrx(dataArray, colIndex)
      : columnHasValueTm(tmDataArray, colIndex)
  selectedColIndex.value = findNextUnoperatedColIndex(colArray, hasValueAtCol)
}

const loadDetail = async (id: number) => {
  pageLoading.value = true
  try {
    const res = await http.get(`/qc/materialTesting/${id}`) as ApiResult<QcMaterialTesting>
    if (res.code !== 200 || !res.data) {
      toast.error(res.msg || '加载失败')
      return
    }

    Object.assign(form, res.data)
    if (form.stage == null || form.stage === '')
      form.stage = '0'
    imgsList.value = res.data.imgs || ''

    bcpArray.length = 0
    bcpArray.push(...parseJsonArray<QcMaterialTestContentItem>(res.data.bcpArray))

    bcArray.length = 0
    bcArray.push(...parseJsonArray<QcMaterialTestBcItem>(res.data.bcArray))

    colArray.length = 0
    dataArray.length = 0
    tmDataArray.length = 0

    const type = res.data.type || ''
    if (TYPE_TITLE_MAP[type])
      uni.setNavigationBarTitle({ title: TYPE_TITLE_MAP[type] })

    if (type === 'xrx') {
      const o = parseTextPayload(res.data.text)
      colArray.push(...(o.colArray || []))
      dataArray.push(...(o.dataArray || []))
      if (!colArray.length || !dataArray.length) {
        toast.warning('暂无测试数据，请先在后台初始化模板')
        selectedColIndex.value = null
        return
      }
      initSelectedCol()
    }
    else if (type === 'tm') {
      const o = parseTextPayload(res.data.text)
      colArray.push(...(o.colArray || []))
      tmDataArray.push(...((o.dataArray || []) as unknown as QcMaterialTestTmRow[]))
      if (!colArray.length || !tmDataArray.length) {
        toast.warning('暂无测试数据，请先在后台初始化模板')
        selectedColIndex.value = null
        return
      }
      initSelectedCol()
    }
    else {
      toast.warning('当前测试类型暂不支持 pad 填写')
      selectedColIndex.value = null
    }
  }
  finally {
    pageLoading.value = false
  }
}

const submit = async () => {
  if (!form.id) {
    toast.error('记录ID缺失')
    return
  }
  if (!canEditResult.value) {
    toast.warning('当前测试类型暂不支持 pad 填写')
    return
  }
  if (selectedColIndex.value === null) {
    toast.warning('请先选择时间列')
    return
  }
  if (isXrx.value && !dataArray.length) {
    toast.warning('暂无测试数据，请先在后台初始化模板')
    return
  }
  if (isTm.value && !tmDataArray.length) {
    toast.warning('暂无测试数据，请先在后台初始化模板')
    return
  }

  try {
    btnLoading.value = true
    const payload = isTm.value
      ? { colArray, dataArray: tmDataArray }
      : { colArray, dataArray }

    const nextDate = calcMaterialTestingNextDate(form.type, form.startDate)
    let stage = form.stage != null && form.stage !== '' ? String(form.stage) : '0'
    // 无下次提醒日期时标记为已完成（与 ruoyi-ui / 后端逻辑一致）
    if (['xrx', 'tm', 'sz'].includes(String(form.type || '')) && !nextDate)
      stage = '1'

    const updateBody: Record<string, unknown> = {
      id: form.id,
      type: form.type,
      text: JSON.stringify(payload),
      nextDate,
      stage,
      conclusion: form.conclusion || '',
      remark: form.remark || '',
      imgs: imgsList.value || '',
    }

    const res = await http.put('/qc/materialTesting', updateBody) as ApiResult<unknown>
    if (res.code === 200) {
      form.nextDate = nextDate || undefined
      form.stage = stage
      toast.success('保存成功')
      uni.$emit('refreshQcMaterialTesting')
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

onLoad(async (options) => {
  const id = Number(options?.id)
  if (!id) {
    toast.error('记录ID缺失')
    return
  }
  await loadDetail(id)
})

onShow(() => {
  forceHideLoading()
  showColPicker.value = false
  showStagePicker.value = false
  showConclusionPicker.value = false
})
</script>

<template>
  <view class="page-material-testing-record">
    <view v-if="pageLoading" class="empty">
      加载中...
    </view>
    <template v-else>
      <QcPanel title="基础信息">
        <MaterialTestBaseInfo
          :form="form"
          :bcp-array="bcpArray"
          :bc-array="bcArray"
        />
        <view class="stage-editor">
          <wd-cell
            title="测试阶段"
            :value="stageLabel"
            is-link
            @click="showStagePicker = true"
          />
        </view>
      </QcPanel>

      <QcPanel v-if="canEditResult" title="测试结果">
        <view class="toolbar">
          <view class="col-picker">
            <wd-cell
              title="选择时间列"
              :value="selectedColLabel || '请选择'"
              is-link
              @click="showColPicker = true"
            />
          </view>
          <view class="toolbar-actions">
            <wd-button
              size="small"
              plain
              :disabled="selectedColIndex === null"
              @click="fillSelectedColumnOk"
            >
              本列全部合格
            </wd-button>
            <wd-button size="small" type="primary" :loading="btnLoading" @click="submit">
              保存
            </wd-button>
          </view>
        </view>

        <view class="hint">
          观察项目后为上次填写参考，每次只编辑当前选中的时间列
        </view>

        <view
          v-if="columnRecordMeta.recordUser || columnRecordMeta.recordTime"
          class="record-meta"
        >
          <text v-if="columnRecordMeta.recordUser">
            操作人: {{ columnRecordMeta.recordUser }}
          </text>
          <text v-if="columnRecordMeta.recordTime">
            操作时间: {{ columnRecordMeta.recordTime }}
          </text>
        </view>

        <view v-if="isXrx && !dataArray.length" class="empty">
          暂无测试数据，请先在后台初始化模板
        </view>
        <view v-else-if="isTm && !tmDataArray.length" class="empty">
          暂无测试数据，请先在后台初始化模板
        </view>

        <wd-table
          v-else-if="isXrx"
          :key="`xrx-${prevColIndex ?? 'none'}`"
          :data="baseTableData"
          :span-method="handleSpan"
          :height="480"
          :row-height="32"
          class="record-table"
        >
          <wd-table-column prop="project" label="测试项目" align="center" :width="140" />
          <wd-table-column prop="method" label="测试方法" :width="140" />
          <wd-table-column prop="standard" label="判定标准" :width="220" />
          <wd-table-column prop="label" label="观察项目" align="center" :width="100" />
          <wd-table-column
            v-if="prevColIndex !== null"
            prop="prev"
            :label="`上次(${prevColLabel})`"
            align="center"
            :width="140"
          >
            <template #value="{ row }">
              <text class="prev-cell">{{ getPrevCellValue(row) || '-' }}</text>
            </template>
          </wd-table-column>
          <wd-table-column prop="value" :label="selectedColLabel || '当次结果'" :width="200">
            <template #value="{ row }">
              <wd-input
                :model-value="getCellValue(row)"
                :disabled="selectedColIndex === null"
                compact
                clearable
                @update:model-value="setCellValue(row, $event)"
              />
            </template>
          </wd-table-column>
          <wd-table-column prop="img" label="图片" align="center" :width="280">
            <template #value="{ row }">
              <ImageUpload
                v-if="selectedColIndex !== null"
                :model-value="getImgValue(row)"
                :limit="9"
                @update:model-value="setImgValue(row, $event)"
              />
              <text v-else>
                请先选择时间列
              </text>
            </template>
          </wd-table-column>
          <wd-table-column prop="video" label="视频" align="center" :width="280">
            <template #value="{ row }">
              <ImageUpload
                v-if="selectedColIndex !== null"
                accept="video"
                :model-value="getVideoValue(row)"
                :limit="3"
                @update:model-value="setVideoValue(row, $event)"
              />
              <text v-else>
                请先选择时间列
              </text>
            </template>
          </wd-table-column>
        </wd-table>

        <wd-table
          v-else-if="isTm"
          :key="`tm-${prevColIndex ?? 'none'}`"
          :data="tmDataArray"
          :height="480"
          :row-height="32"
          class="record-table"
        >
          <wd-table-column prop="temperature" label="温度" align="center" :width="140">
            <template #value="{ row }">
              <wd-input
                v-model="row.temperature"
                type="number"
                compact
                clearable
              />
            </template>
          </wd-table-column>
          <wd-table-column prop="nums" label="样品数量pcs" align="center" :width="140">
            <template #value="{ row }">
              <wd-input
                v-model="row.nums"
                type="number"
                compact
                clearable
              />
            </template>
          </wd-table-column>
          <wd-table-column
            v-if="prevColIndex !== null"
            prop="prev"
            :label="`上次(${prevColLabel})`"
            align="center"
            :width="140"
          >
            <template #value="{ row }">
              <text class="prev-cell">{{ getTmPrevCellValue(row) || '-' }}</text>
            </template>
          </wd-table-column>
          <wd-table-column prop="value" :label="selectedColLabel || '当次结果'" :width="200">
            <template #value="{ row }">
              <wd-input
                :model-value="getTmCellValue(row)"
                :disabled="selectedColIndex === null"
                compact
                clearable
                @update:model-value="setTmCellValue(row, $event)"
              />
            </template>
          </wd-table-column>
          <wd-table-column prop="img" label="图片" align="center" :width="280">
            <template #value="{ row }">
              <ImageUpload
                :model-value="getTmImgValue(row)"
                :limit="9"
                @update:model-value="setTmImgValue(row, $event)"
              />
            </template>
          </wd-table-column>
        </wd-table>
      </QcPanel>

      <view v-else class="empty">
        当前测试类型暂不支持 pad 填写
      </view>

      <QcPanel title="结论">
        <view class="conclusion-panel">
          <wd-cell
            title="结论"
            :value="conclusionLabel"
            is-link
            @click="showConclusionPicker = true"
          />
          <view class="remark-editor">
            <text class="field-label">描述</text>
            <wd-input
              v-model="form.remark"
              placeholder="请输入描述"
              clearable
            />
          </view>
          <view class="imgs-editor">
            <text class="field-label">图片</text>
            <ImageUpload v-model="imgsList" />
          </view>
        </view>
      </QcPanel>
    </template>

    <wd-select-picker
      v-model="selectedColPickerValue"
      v-model:visible="showColPicker"
      type="radio"
      title="选择时间列"
      :columns="colOptions"
    />
    <wd-select-picker
      v-model="form.stage"
      v-model:visible="showStagePicker"
      type="radio"
      title="测试阶段"
      :columns="stageOptions"
    />
    <wd-select-picker
      v-model="form.conclusion"
      v-model:visible="showConclusionPicker"
      type="radio"
      title="选择结论"
      :columns="conclusionOptions"
    />
  </view>
</template>

<style scoped lang="scss">
.page-material-testing-record {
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

.stage-editor {
  margin-top: 8px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--wot-color-bg, #f7f8fa);
}

.toolbar-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
}

.hint {
  margin-bottom: 12px;
  color: var(--wot-color-theme, #4d80f0);
  font-size: 13px;
}

.record-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
  color: var(--wot-text-secondary, #999);
  font-size: 12px;
}

.empty {
  padding: 40px 12px;
  text-align: center;
  color: var(--wot-text-secondary, #999);
}

.record-table {
  --wot-table-cell-padding: 2px 8px;
  --wot-table-cell-font-size: 12px;
  --wot-table-cell-line-height: 18px;
}

.prev-cell {
  color: var(--wot-text-secondary, #666);
  font-size: 12px;
}

.conclusion-panel {
  overflow: hidden;
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
}

.remark-editor,
.imgs-editor {
  padding: 12px 16px;
}

.field-label {
  display: block;
  margin-bottom: 8px;
  color: var(--wot-text-secondary, #666);
  font-size: 14px;
}
</style>
