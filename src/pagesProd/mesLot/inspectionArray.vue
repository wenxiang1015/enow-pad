<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { InspectionStandardItem } from '@/utils/mesLotInspectionArray'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {

  normalizeInspectionItem,
} from '@/utils/mesLotInspectionArray'
import http from '@/utils/request'

definePage({
  name: 'mesLotInspectionArray',
  style: {
    navigationBarTitleText: '检验项目',
  },
})

/**
 * 检验项目维护规则
 * 1. 未维护 inspectionArray 时，按 opNo / processNo 自动带出默认项
 *    - GB（灌包）：灌装项 + 包装项 + 动态称固定项
 *    - BZ（包装）：包装项 + 动态称固定项
 *    - GZ（灌装）：灌装项 + 动态称固定项
 * 2. 动态称上限 / 中限 / 下限为固定项，不可删除
 * 3. 可手动新增行；提交时检查项目必填，label 与 standard 均为空的行会被忽略
 */
const INSPECTION_RULES = [
  '未维护时按工序自动带出默认检验项目。',
  '灌包(GB)：灌装 + 包装 + 动态称；包装(BZ)：包装 + 动态称；灌装(GZ)：灌装 + 动态称。',
  '动态称上限、中限、下限为固定项，不可删除。',
  '可新增检验项目；提交时检查项目必填，空行自动忽略。',
] as const

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)
const dayLineId = ref<number>()
const itemArray = ref<InspectionStandardItem[]>([])

/** 灌装默认 */
const GZ_ITEMS: InspectionStandardItem[] = [
  { label: '料体灌装温度 ℃', standard: '' },
  { label: '冷却温度 ℃', standard: '' },
  { label: '封口温度 ℃', standard: '' },
]

/** 包装默认 */
const BZ_ITEMS: InspectionStandardItem[] = [
  { label: '烟包温度℃', standard: '' },
  { label: '收缩温度℃', standard: '' },
]

/** 动态称固定项（始终带出） */
const FIXED_WEIGHT_ITEMS: InspectionStandardItem[] = [
  { label: '动态称上限', standard: '' },
  { label: '动态称中限', standard: '' },
  { label: '动态称下限', standard: '' },
]

const FIXED_WEIGHT_LABELS = new Set(FIXED_WEIGHT_ITEMS.map(item => item.label))

const cloneItems = (items: InspectionStandardItem[]) => items.map(item => ({ ...item }))

const getDefaultItems = (opNo?: string, processNo?: string): InspectionStandardItem[] => {
  const process = String(processNo ?? '').trim().toUpperCase()
  const op = String(opNo ?? '').trim().toUpperCase()

  let typeItems: InspectionStandardItem[] = []
  if (process === 'GB' || op === 'GB') {
    // 灌包：灌装 + 包装
    typeItems = [...GZ_ITEMS, ...BZ_ITEMS]
  }
  else if (op === 'BZ') {
    typeItems = [...BZ_ITEMS]
  }
  else if (op === 'GZ') {
    typeItems = [...GZ_ITEMS]
  }

  return cloneItems([...typeItems, ...FIXED_WEIGHT_ITEMS])
}

const parseInspectionArray = (
  raw: string | undefined,
  opNo?: string,
  processNo?: string,
): InspectionStandardItem[] => {
  if (!raw?.trim())
    return getDefaultItems(opNo, processNo)
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0)
      return getDefaultItems(opNo, processNo)
    return parsed.map(normalizeInspectionItem)
  }
  catch {
    return getDefaultItems(opNo, processNo)
  }
}

const addItem = () => {
  itemArray.value.push({ label: '', standard: '' })
}

const delItem = (index: number) => {
  const row = itemArray.value[index]
  if (row?.label && FIXED_WEIGHT_LABELS.has(row.label)) {
    toast.error('动态称项目为固定项，不可删除')
    return
  }
  itemArray.value.splice(index, 1)
}

const init = async (id: number) => {
  if (!id)
    return
  dayLineId.value = id
  loading.loading('加载中...')
  try {
    const res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (res.code === 200 && res.data) {
      itemArray.value = parseInspectionArray(
        res.data.inspectionArray,
        res.data.opNo,
        res.data.processNo,
      )
    }
    else {
      toast.error(res.msg || '加载失败')
    }
  }
  finally {
    loading.close()
  }
}

const submit = async () => {
  if (!dayLineId.value) {
    toast.error('排班信息不存在')
    return
  }

  const rows = itemArray.value
    .map(normalizeInspectionItem)
    .filter(item => item.label.trim() || item.standard.trim())

  for (const item of rows) {
    if (!item.label.trim()) {
      toast.error('请填写检查项目')
      return
    }
  }

  btnLoading.value = true
  try {
    const res = await http.put<ApiResult<unknown>>('/production/mesLotDayLine', {
      id: dayLineId.value,
      inspectionArray: JSON.stringify(rows),
    })
    if (res.code === 200) {
      toast.success({
        msg: '提交成功',
        closed() {
          uni.navigateBack()
        },
      })
    }
    else {
      toast.error(res.msg || '提交失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

let eventChannel: UniApp.EventChannel | null = null

onLoad(() => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel = null
})
</script>

<template>
  <view class="page-wrapper">
    <view class="section-title">
      检验项目
    </view>

    <view class="rule-box">
      <view class="rule-title">
        维护说明
      </view>
      <view v-for="(rule, index) in INSPECTION_RULES" :key="index" class="rule-item">
        {{ index + 1 }}. {{ rule }}
      </view>
    </view>

    <view class="table-wrap">
      <view class="header-add" @click="addItem">
        <wd-icon name="plus-circle" color="var(--wot-success-main)" size="20px" />
      </view>
      <wd-table :data="itemArray">
        <wd-table-column prop="label" label=" " align="center" :width="60">
          <template #value="{ index }">
            <wd-icon name="minus-circle" color="var(--wot-error-main)" @click="delItem(index)" />
          </template>
        </wd-table-column>
        <wd-table-column prop="label" label="检查项目" align="center" :width="220">
          <template #value="{ row }">
            <wd-input v-model="row.label" placeholder="请输入检查项目" />
          </template>
        </wd-table-column>
        <wd-table-column prop="standard" label="标准要求" align="center" :width="280">
          <template #value="{ row }">
            <wd-input v-model="row.standard" placeholder="请输入标准要求" />
          </template>
        </wd-table-column>
      </wd-table>
    </view>

    <view class="bottom-btn">
      <wd-button block :loading="btnLoading" @click="submit">
        提交
      </wd-button>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page-wrapper {
  padding: 20rpx 24rpx 40rpx;
}

.section-title {
  margin-bottom: 16rpx;
  padding-left: 12rpx;
  border-left: 8rpx solid var(--wot-theme-color, #007aff);
  font-size: 28rpx;
  font-weight: 600;
  color: var(--wot-text-primary, #333);
}

.rule-box {
  margin-bottom: 20rpx;
  padding: 20rpx 24rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-secondary, #f7f8fa);
}

.rule-title {
  margin-bottom: 12rpx;
  font-size: 26rpx;
  font-weight: 600;
  color: var(--wot-text-primary, #333);
}

.rule-item {
  font-size: 24rpx;
  line-height: 1.6;
  color: var(--wot-text-secondary, #666);

  & + & {
    margin-top: 8rpx;
  }
}

.table-wrap {
  position: relative;
}

.header-add {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 60px;
  height: 40px;
}

.bottom-btn {
  margin-top: 40rpx;
}
</style>
