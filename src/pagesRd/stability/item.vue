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
import {
  calcStabilityNextDate,
  consolidateGroupsColumnMeta,
  fillGroupColumnOk,
  findGroupByTemp,
  getCellValue,
  getGroupColumnRecordMeta,
  parseJsonArray,
  selectDefaultColIndex,
  setGroupCellValue,
} from '@/utils/rd/stabilityRecord'
import {
  buildStabilityTables,
  resolveDefaultTemplateKey,
} from '@/utils/rd/stabilityTemplate'
import http from '@/utils/request'

definePage({
  name: 'rdStabilityItem',
  style: {
    navigationBarTitleText: '扫码录入',
  },
})

const toast = useGlobalToast()
const btnLoading = ref(false)
const pageLoading = ref(false)
const showColPicker = ref(false)
const stabilityId = ref<number | null>(null)
const scanTemp = ref('')
const productName = ref('')
const labNo = ref('')
const startTime = ref('')
const isCycle = ref(false)
const groupIndex = ref(-1)
const selectedColIndex = ref<number | null>(null)

const baseColArray = reactive<StabilityColItem[]>([])
const recordArray = reactive<StabilityRecordGroup[]>([])
const cycleRecordArray = reactive<StabilityRecordGroup[]>([])
const cycleColArray = reactive<StabilityColItem[]>([])
const activeColArray = reactive<StabilityColItem[]>([])
const matchedGroup = ref<StabilityRecordGroup | null>(null)

const colOptions = computed<Options[]>(() =>
  activeColArray.map((c, index) => ({
    label: c.label || (`col-${index + 1}`),
    value: index,
  })),
)

const selectedColLabel = computed(() => {
  if (selectedColIndex.value === null)
    return ''
  return activeColArray[selectedColIndex.value]?.label || ''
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

const testItems = computed<StabilityTestItem[]>(() => matchedGroup.value?.array || [])

const getItemCellValue = (item: StabilityTestItem) =>
  getCellValue(item, selectedColIndex.value)

const setItemCellValue = (item: StabilityTestItem, value: string | number) =>
  setGroupCellValue(matchedGroup.value, item, selectedColIndex.value, value)

const columnRecordMeta = computed(() =>
  getGroupColumnRecordMeta(matchedGroup.value, selectedColIndex.value),
)

const fillSelectedColumnOk = () => {
  if (selectedColIndex.value === null) {
    toast.warning('请先选择要填写的检测日期列')
    return
  }
  fillGroupColumnOk(matchedGroup.value, selectedColIndex.value, selectedColLabel.value)
}

const loadDetail = async (id: number, temp: string) => {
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
    scanTemp.value = temp

    recordArray.length = 0
    recordArray.push(...parseJsonArray<StabilityRecordGroup>(res.data.recordArray))

    baseColArray.length = 0
    baseColArray.push(...parseJsonArray<StabilityColItem>(res.data.colArray))

    cycleRecordArray.length = 0
    cycleRecordArray.push(...parseJsonArray<StabilityRecordGroup>(res.data.cycleRecordArray))

    cycleColArray.length = 0
    cycleColArray.push(...parseJsonArray<StabilityColItem>(res.data.cycleColArray))

    if (!recordArray.length) {
      const built = buildStabilityTables(resolveDefaultTemplateKey(res.data.customerName))
      recordArray.length = 0
      recordArray.push(...built.recordArray)
      baseColArray.length = 0
      baseColArray.push(...built.colArray)
      cycleRecordArray.length = 0
      cycleRecordArray.push(...built.cycleRecordArray)
      cycleColArray.length = 0
      cycleColArray.push(...built.cycleColArray)
      if (stabilityId.value) {
        await http.put('/rd/stability', {
          id: stabilityId.value,
          colArray: JSON.stringify(baseColArray),
          recordArray: JSON.stringify(recordArray),
          cycleColArray: JSON.stringify(cycleColArray),
          cycleRecordArray: JSON.stringify(cycleRecordArray),
        })
      }
    }

    // 先匹配温度组拿到列，再合并 meta，最后选中下一未填列
    const matched = findGroupByTemp(
      temp,
      recordArray,
      baseColArray,
      cycleRecordArray,
      cycleColArray,
    )
    if (!matched) {
      matchedGroup.value = null
      groupIndex.value = -1
      toast.error(`未找到温度「${temp}」对应的检测模板`)
      return
    }

    isCycle.value = matched.isCycle
    groupIndex.value = matched.groupIndex
    matchedGroup.value = matched.group
    activeColArray.length = 0
    activeColArray.push(...matched.colArray)

    const groups = matched.isCycle ? cycleRecordArray : recordArray
    consolidateGroupsColumnMeta(groups, activeColArray.length)

    if (!activeColArray.length) {
      toast.warning('暂无检测日期列，请先在后台初始化模板')
      selectedColIndex.value = null
      return
    }
    selectedColIndex.value = selectDefaultColIndex(groups, activeColArray.length)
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
  if (!matchedGroup.value) {
    toast.warning('未匹配到检测模板')
    return
  }

  try {
    btnLoading.value = true
    const nextDate = calcStabilityNextDate(baseColArray, startTime.value, recordArray)
    const payload: Record<string, unknown> = { id: stabilityId.value }
    if (isCycle.value)
      payload.cycleRecordArray = JSON.stringify(cycleRecordArray)
    else
      payload.recordArray = JSON.stringify(recordArray)

    if (nextDate)
      payload.nextDate = nextDate
    else
      payload.params = { clearNextDate: true }

    const res = await http.put('/rd/stability', payload) as ApiResult<unknown>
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

onLoad(async (options) => {
  const id = Number(options?.id)
  const temp = decodeURIComponent(String(options?.temp || '')).trim()
  if (!Number.isFinite(id) || id <= 0 || !temp) {
    toast.error('缺少 id 或 temp 参数')
    return
  }
  await loadDetail(id, temp)
})
</script>

<template>
  <view class="page-rd-stability-item">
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
      <text v-if="productName">
        产品: {{ productName }}
      </text>
      <text v-if="labNo">
        实验室编码: {{ labNo }}
      </text>
      <text v-if="scanTemp">
        扫码温度: {{ scanTemp }}
      </text>
      <text v-if="matchedGroup?.period">
        检测周期: {{ matchedGroup.period }}
      </text>
      <text class="hint">
        仅填写当前温度下各检测项目的当次结果
      </text>
    </view>

    <view v-if="pageLoading" class="empty">
      加载中...
    </view>
    <view v-else-if="!matchedGroup" class="empty">
      未找到匹配的检测模板，请确认二维码温度与后台模板一致
    </view>
    <view v-else-if="!testItems.length" class="empty">
      当前温度下暂无检测项目
    </view>
    <view v-else class="item-list">
      <view
        v-for="(item, index) in testItems"
        :key="index"
        class="item-row"
      >
        <view class="item-label">
          {{ item.label || '-' }}
        </view>
        <view class="item-input">
          <wd-input
            :model-value="getItemCellValue(item)"
            :disabled="selectedColIndex === null"
            clearable
            placeholder="请输入"
            @update:model-value="setItemCellValue(item, $event)"
          />
        </view>
      </view>
      <view
        v-if="columnRecordMeta.recordUser || columnRecordMeta.recordTime"
        class="record-meta"
      >
        <text v-if="columnRecordMeta.recordUser">
          填写人: {{ columnRecordMeta.recordUser }}
        </text>
        <text v-if="columnRecordMeta.recordTime">
          填写时间: {{ columnRecordMeta.recordTime }}
        </text>
      </view>
    </view>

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
.page-rd-stability-item {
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

.item-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.item-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
}

.item-label {
  flex-shrink: 0;
  width: 100px;
  color: var(--wot-text-primary, #333);
  font-size: 14px;
}

.item-input {
  flex: 1;
  min-width: 0;
}

.record-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
  padding: 12px;
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
  color: var(--wot-text-secondary, #999);
  font-size: 12px;
}
</style>