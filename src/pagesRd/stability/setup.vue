<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Stability } from '@/types/rd/stability'
import { onLoad } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { parseJsonArray } from '@/utils/rd/stabilityRecord'
import {
  buildStabilityTables,
  DEFAULT_COL_LABELS,
  DEFAULT_CYCLE,
  DEFAULT_PERIOD,
  PRESET_TEMPLATES,
  resolveDefaultTemplateKey,
  type CycleConfig,
  type TemplateKey,
  type TemplateRow,
} from '@/utils/rd/stabilityTemplate'
import http from '@/utils/request'

definePage({
  name: 'rdStabilitySetup',
  style: {
    navigationBarTitleText: '手动调整',
  },
})

interface LabelItem {
  label: string
}

const toast = useGlobalToast()
const btnLoading = ref(false)
const pageLoading = ref(false)
const stabilityId = ref<number | null>(null)
const hasExistingData = ref(false)
const selectedTemplate = ref<TemplateKey | null>(null)
const activeCycle = reactive<CycleConfig>({
  template: DEFAULT_CYCLE.template,
  period: DEFAULT_CYCLE.period,
  cols: [...DEFAULT_CYCLE.cols],
})

const templateRows = reactive<TemplateRow[]>([])
const templateItems = reactive<LabelItem[]>([])
const templateCols = reactive<LabelItem[]>([])

const applyPreset = (key: TemplateKey) => {
  const preset = PRESET_TEMPLATES.find(item => item.key === key)
  if (!preset)
    return

  selectedTemplate.value = key
  templateRows.length = 0
  templateRows.push(...preset.rows.map(r => ({ ...r })))
  templateItems.length = 0
  templateItems.push(...preset.items.map(label => ({ label })))
  templateCols.length = 0
  templateCols.push(...preset.cols.map(label => ({ label })))
  activeCycle.template = preset.cycle.template
  activeCycle.period = preset.cycle.period
  activeCycle.cols = [...preset.cycle.cols]
}

const selectTemplate = (key: TemplateKey) => {
  applyPreset(key)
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
    const defaultKey = resolveDefaultTemplateKey(res.data.customerName)

    const recordArray = parseJsonArray<StabilityRecordGroup>(res.data.recordArray)
    const colArray = parseJsonArray<StabilityColItem>(res.data.colArray)
    hasExistingData.value = recordArray.length > 0

    if (recordArray.length) {
      templateRows.length = 0
      templateRows.push(...recordArray.map(r => ({
        template: r.template || '',
        period: r.period || DEFAULT_PERIOD,
      })))
      const firstItems = recordArray[0]?.array || []
      templateItems.length = 0
      templateItems.push(
        ...(firstItems.length
          ? firstItems.map(a => ({ label: a.label || '' }))
          : PRESET_TEMPLATES[0].items.map(label => ({ label }))),
      )
      templateCols.length = 0
      templateCols.push(
        ...(colArray.length
          ? colArray.map(c => ({ label: c.label || '' }))
          : DEFAULT_COL_LABELS.map(label => ({ label }))),
      )

      const cycleRecordArray = parseJsonArray<StabilityRecordGroup>(res.data.cycleRecordArray)
      const cycleColArray = parseJsonArray<StabilityColItem>(res.data.cycleColArray)
      if (cycleRecordArray.length) {
        activeCycle.template = cycleRecordArray[0].template || DEFAULT_CYCLE.template
        activeCycle.period = cycleRecordArray[0].period || DEFAULT_CYCLE.period
      }
      if (cycleColArray.length)
        activeCycle.cols = cycleColArray.map(c => c.label || '').filter(Boolean)

      const matched = PRESET_TEMPLATES.find((preset) => {
        if (preset.rows.length !== templateRows.length)
          return false
        return preset.rows.every((row, index) =>
          row.template === templateRows[index]?.template
          && row.period === templateRows[index]?.period)
      })
      selectedTemplate.value = matched?.key ?? null
    }
    else {
      applyPreset(defaultKey)
    }
  }
  finally {
    pageLoading.value = false
  }
}

const addTemplateRow = () => {
  templateRows.push({ template: '', period: DEFAULT_PERIOD })
}

const delTemplateRow = (index: number) => {
  templateRows.splice(index, 1)
}

const addTemplateItem = () => {
  templateItems.push({ label: '' })
}

const delTemplateItem = (index: number) => {
  templateItems.splice(index, 1)
}

const addTemplateCol = () => {
  templateCols.push({ label: '' })
}

const delTemplateCol = (index: number) => {
  templateCols.splice(index, 1)
}

const buildPayload = () => {
  const rows = templateRows.filter(r => (r.template || '').trim() || (r.period || '').trim())
  const items = templateItems.map(i => (i.label || '').trim()).filter(Boolean)
  const cols = templateCols.map(c => (c.label || '').trim()).filter(Boolean)
  return { rows, items, cols }
}

const applyAndSave = async () => {
  if (!stabilityId.value) {
    toast.error('记录ID缺失')
    return
  }

  const { rows, items, cols } = buildPayload()
  if (!rows.length) {
    toast.warning('请至少配置一条基础测试温度/周期')
    return
  }
  if (!items.length) {
    toast.warning('请至少配置一个检测项目')
    return
  }
  if (!cols.length) {
    toast.warning('请至少配置一个表头列')
    return
  }

  const { recordArray, colArray, cycleColArray, cycleRecordArray } = buildStabilityTables(
    selectedTemplate.value || 'yinong1',
    rows,
    items,
    cols,
    {
      template: activeCycle.template,
      period: activeCycle.period,
      cols: activeCycle.cols.length ? [...activeCycle.cols] : [...DEFAULT_CYCLE.cols],
    },
  )

  try {
    btnLoading.value = true
    const res = await http.put('/rd/stability', {
      id: stabilityId.value,
      colArray: JSON.stringify(colArray),
      recordArray: JSON.stringify(recordArray),
      cycleColArray: JSON.stringify(cycleColArray),
      cycleRecordArray: JSON.stringify(cycleRecordArray),
    }) as ApiResult<unknown>

    if (res.code === 200) {
      toast.success('已生成，可直接填写')
      uni.$emit('refreshRdStabilityRecord')
      uni.$emit('refreshRdStability')
      setTimeout(() => uni.navigateBack(), 400)
    }
    else {
      toast.error(res.msg || '保存失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

const confirm = async () => {
  const { rows, items, cols } = buildPayload()
  if (!rows.length) {
    toast.warning('请至少配置一条基础测试温度/周期')
    return
  }
  if (!items.length) {
    toast.warning('请至少配置一个检测项目')
    return
  }
  if (!cols.length) {
    toast.warning('请至少配置一个表头列')
    return
  }

  if (hasExistingData.value) {
    const modalRes = await new Promise<UniApp.ShowModalRes>((resolve) => {
      uni.showModal({
        title: '提示',
        content: '应用后将重新生成基础测试和循环测试表格，并清空已填写的数据，是否继续？',
        success: resolve,
        fail: () => resolve({ confirm: false, cancel: true } as UniApp.ShowModalRes),
      })
    })
    if (!modalRes.confirm)
      return
  }

  await applyAndSave()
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
  <view class="page-rd-stability-setup">
    <view v-if="pageLoading" class="empty">
      加载中...
    </view>
    <template v-else>
      <view class="section">
        <text class="section-title">
          选择模板
        </text>
        <view class="template-select">
          <view
            v-for="opt in PRESET_TEMPLATES"
            :key="opt.key"
            class="template-chip"
            :class="{ active: selectedTemplate === opt.key }"
            @click="selectTemplate(opt.key)"
          >
            {{ opt.label }}
          </view>
        </view>
      </view>

      <view class="section">
        <view class="section-header">
          <text class="section-title">
            基础测试（温度 / 检测周期）
          </text>
          <wd-button size="small" plain @click="addTemplateRow">
            添加
          </wd-button>
        </view>
        <view v-if="!templateRows.length" class="section-empty">
          暂无温度行，请添加
        </view>
        <view
          v-for="(r, ri) in templateRows"
          :key="`row-${ri}`"
          class="edit-card"
        >
          <view class="edit-card-head">
            <text class="edit-card-index">
              #{{ ri + 1 }}
            </text>
            <view class="icon-btn" @click="delTemplateRow(ri)">
              <wd-icon name="delete" size="18px" color="#F56C6C" />
            </view>
          </view>
          <view class="field-row">
            <text class="field-label">
              温度
            </text>
            <wd-input v-model="r.template" clearable placeholder="如 25℃" />
          </view>
          <view class="field-row">
            <text class="field-label">
              检测周期
            </text>
            <wd-input v-model="r.period" clearable placeholder="如 3月" />
          </view>
        </view>
      </view>

      <view class="section">
        <view class="section-header">
          <text class="section-title">
            检测项目
          </text>
          <wd-button size="small" plain @click="addTemplateItem">
            添加
          </wd-button>
        </view>
        <view
          v-for="(item, ii) in templateItems"
          :key="`item-${ii}`"
          class="edit-card compact"
        >
          <view class="inline-row">
            <wd-input v-model="item.label" clearable placeholder="如 PH" />
            <view class="icon-btn" @click="delTemplateItem(ii)">
              <wd-icon name="delete" size="18px" color="#F56C6C" />
            </view>
          </view>
        </view>
      </view>

      <view class="section">
        <view class="section-header">
          <text class="section-title">
            表头列（检测时间点）
          </text>
          <wd-button size="small" plain @click="addTemplateCol">
            添加
          </wd-button>
        </view>
        <view
          v-for="(col, ci) in templateCols"
          :key="`col-${ci}`"
          class="edit-card compact"
        >
          <view class="inline-row">
            <wd-input v-model="col.label" clearable placeholder="如 1周" />
            <view class="icon-btn" @click="delTemplateCol(ci)">
              <wd-icon name="delete" size="18px" color="#F56C6C" />
            </view>
          </view>
        </view>
      </view>

      <view class="footer">
        <wd-button block type="primary" :loading="btnLoading" @click="confirm">
          确认并返回填写
        </wd-button>
      </view>
    </template>
  </view>
</template>

<style scoped lang="scss">
.page-rd-stability-setup {
  padding: 12px 12px 28px;
}

.section {
  margin-bottom: 16px;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.section-title {
  color: var(--wot-text-color, #333);
  font-weight: 600;
  font-size: 15px;
}

.template-select {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.template-chip {
  flex: 1;
  padding: 10px 8px;
  border: 1px solid var(--wot-color-border, #e5e5e5);
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
  color: var(--wot-text-color, #333);
  text-align: center;
  font-size: 14px;
}

.template-chip.active {
  border-color: var(--wot-color-theme, #4d80f0);
  background: var(--wot-color-theme, #4d80f0);
  color: #fff;
  font-weight: 600;
}

.section-empty {
  padding: 16px 12px;
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
  color: var(--wot-text-secondary, #999);
  text-align: center;
  font-size: 13px;
}

.edit-card {
  margin-bottom: 8px;
  padding: 8px 10px 10px;
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
}

.edit-card.compact {
  padding: 8px 10px;
}

.edit-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}

.edit-card-index {
  color: var(--wot-text-secondary, #999);
  font-size: 12px;
}

.field-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 4px;
  padding: 0 4px;
}

.field-label {
  flex-shrink: 0;
  width: 72px;
  color: var(--wot-text-color, #333);
  font-size: 14px;
}

.inline-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.icon-btn {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
}

.footer {
  margin-top: 8px;
}

.empty {
  padding: 40px 12px;
  color: var(--wot-text-secondary, #999);
  text-align: center;
}
</style>
