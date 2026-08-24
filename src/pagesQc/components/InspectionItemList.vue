<script setup lang="ts">
import type { Options } from '@/types/common/options'
import type { JcYqItem, MaterialInspectionItem } from '@/types/qc/materialRecord'
import { computed, ref } from 'vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  loadStandardItemArray,
  mergeItemArrayPreserveResults,
} from '@/utils/qc/materialInspection'
import { getDictData, getOptionsLabel } from '@/utils/tools'

const props = defineProps<{
  itemName?: string
  itemCode?: string
  jcYqList: JcYqItem[]
}>()

const itemArray = defineModel<MaterialInspectionItem[]>({ required: true })
const btnLoading = defineModel<boolean>('loading', { default: false })

const toast = useGlobalToast()
const showConclusionPicker = ref(false)
const showFrequencyPicker = ref(false)
const showYqPicker = ref(false)
const currentRow = ref<MaterialInspectionItem | null>(null)

const conclusionOptions = computed<Options[]>(() => {
  const dict = getDictData('ZXJG')
  if (dict?.length) {
    return dict.map((item: { text: string, value: string }) => ({ label: item.text, value: item.value }))
  }
  return [
    { label: '合格', value: '合格' },
    { label: '不合格', value: '不合格' },
    { label: '未检测', value: '未检测' },
  ]
})
const frequencyOptions: Options[] = [
  { label: '批检', value: '批检' },
  { label: '型检', value: '型检' },
]
const yqPickerColumns = computed(() => props.jcYqList.map(item => ({
  label: item.title,
  value: String(item.id),
})))

const currentYqModel = computed({
  get: () => {
    if (!currentRow.value?.yqIds?.length)
      return []
    return currentRow.value.yqIds.map(id => String(id))
  },
  set: (values: string[]) => {
    if (!currentRow.value)
      return
    currentRow.value.yqIds = values.map(v => Number(v))
  },
})
const currentFrequencyModel = computed({
  get: () => currentRow.value?.frequency || '',
  set: (value: string) => {
    if (currentRow.value)
      currentRow.value.frequency = value
  },
})
const currentConclusionModel = computed({
  get: () => currentRow.value?.conclusion || '',
  set: (value: string) => {
    if (currentRow.value)
      currentRow.value.conclusion = value
  },
})

const getYqLabels = (item: MaterialInspectionItem) => {
  if (!item.yqIds?.length)
    return '请选择'
  return item.yqIds
    .map(id => props.jcYqList.find(yq => yq.id === id)?.title)
    .filter(Boolean)
    .join('、') || '请选择'
}

const getMethodParam = (item: MaterialInspectionItem, index: number | string) => {
  const i = Number(index)
  const key = `param_ava_${i}`
  if (!item.dataArray?.[i])
    return ''
  return item.dataArray[i][key] ?? ''
}

const setMethodParam = (item: MaterialInspectionItem, index: number | string, value: string) => {
  const i = Number(index)
  const key = `param_ava_${i}`
  if (!item.dataArray?.[i])
    return
  item.dataArray[i][key] = value
}

const openYqPicker = (row: MaterialInspectionItem) => {
  currentRow.value = row
  showYqPicker.value = true
}

const openFrequencyPicker = (row: MaterialInspectionItem) => {
  currentRow.value = row
  showFrequencyPicker.value = true
}

const openConclusionPicker = (row: MaterialInspectionItem) => {
  currentRow.value = row
  showConclusionPicker.value = true
}

const bringIn = async () => {
  uni.showModal({
    title: '提示',
    content: '是否重新带入标准？',
    success: async (modalRes) => {
      if (!modalRes.confirm)
        return
      btnLoading.value = true
      try {
        const oldItems = itemArray.value.slice()
        const newItems = await loadStandardItemArray(props.itemName, props.itemCode)
        itemArray.value = mergeItemArrayPreserveResults(newItems, oldItems)
        toast.success('标准已重新带入')
      }
      finally {
        btnLoading.value = false
      }
    },
  })
}
</script>

<template>
  <view class="inspection-item-list">
    <view class="tab-toolbar">
      <wd-button size="small" :loading="btnLoading" @click="bringIn">
        重新带入标准
      </wd-button>
    </view>

    <view v-if="!itemArray.length" class="qc-empty-tip">
      暂无检验项目
    </view>

    <wd-table v-else :data="itemArray">
      <wd-table-column prop="category" label="类型" align="center" :width="120" fixed />
      <wd-table-column prop="title" label="检测项目" align="center" :width="120" fixed />
      <wd-table-column prop="yqIds" label="检验仪器" align="center" :width="320">
        <template #value="{ row }">
          <view class="cell-link" @click="openYqPicker(row)">
            <text>{{ getYqLabels(row) }}</text>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="standardVal" label="检验标准" align="center" :width="320">
        <template #value="{ row }">
          <view class="table-cell-textarea-wrap">
            <wd-textarea
              v-model="row.standardVal"
              auto-height
              custom-style="width: 100%; display: block;"
            />
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="methodCode" label="检测方法编号" align="center" :width="240">
        <template #value="{ row }">
          {{ row.methodCode || '-' }}
        </template>
      </wd-table-column>
      <wd-table-column prop="methodArray" label="检测方法" align="center" :width="320">
        <template #value="{ row }">
          <view v-if="row.methodArray?.length" class="method-cell">
            <template v-for="(segment, methodIndex) in row.methodArray" :key="methodIndex">
              <text>{{ segment }}</text>
              <wd-input
                v-if="Number(methodIndex) < row.methodArray.length - 1"
                :model-value="getMethodParam(row, methodIndex)"
                class="method-param-input"
                @update:model-value="setMethodParam(row, methodIndex, $event)"
              />
            </template>
          </view>
          <text v-else>-</text>
        </template>
      </wd-table-column>
      <wd-table-column prop="frequency" label="检验频次" align="center" :width="120">
        <template #value="{ row }">
          <view class="cell-link" @click="openFrequencyPicker(row)">
            <text>{{ row.frequency || '请选择' }}</text>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="result" label="检验结果" align="center" :width="120">
        <template #value="{ row }">
          <textarea v-model="row.result" />
        </template>
      </wd-table-column>
      <wd-table-column prop="conclusion" label="结论" align="center" :width="120">
        <template #value="{ row }">
          <view class="cell-link" @click="openConclusionPicker(row)">
            <text>{{ getOptionsLabel(conclusionOptions, row.conclusion || '') || '请选择' }}</text>
          </view>
        </template>
      </wd-table-column>
    </wd-table>

    <wd-select-picker
      v-model="currentYqModel"
      v-model:visible="showYqPicker"
      type="checkbox"
      :columns="yqPickerColumns"
    />
    <wd-select-picker
      v-model="currentFrequencyModel"
      v-model:visible="showFrequencyPicker"
      type="radio"
      :columns="frequencyOptions"
    />
    <wd-select-picker
      v-model="currentConclusionModel"
      v-model:visible="showConclusionPicker"
      type="radio"
      :columns="conclusionOptions"
    />
  </view>
</template>

<style scoped lang="scss">
@use './styles/qc-common.scss' as *;

.tab-toolbar {
  margin: 12px 0;
}

.cell-link {
  min-height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--wot-text-main);
}

.table-cell-textarea-wrap {
  width: 300px;
  box-sizing: border-box;
}

:deep(.table-cell-textarea-wrap .wd-textarea) {
  width: 100% !important;
}

:deep(.table-cell-textarea-wrap .wd-textarea__inner),
:deep(.table-cell-textarea-wrap .wd-textarea__value),
:deep(.table-cell-textarea-wrap textarea) {
  width: 100% !important;
  box-sizing: border-box;
}

.method-cell {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 13px;
  line-height: 1.5;
  text-align: left;
}

.method-param-input {
  width: 100px;
  flex-shrink: 0;
}
</style>
