<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { SimpleFileItem } from '@/types/common/simpleFileItem'
import type { JcXmItem } from '@/types/qc/jcXmItem'
import type { PackagingProtection } from '@/types/qc/packagingProtection'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

definePage({
  name: 'mesLotPackagingSave',
  style: {
    navigationBarTitleText: '包装防护',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)
const form = reactive<PackagingProtection>({
  id: undefined,
  lotNo: '',
  lotCode: '',
  stage: '',
  imgs: '',
  remark: '',
})
const itemArray = reactive<any[]>([])
const jcXmItemList = reactive<JcXmItem[]>([])
const jcXmItemIds = reactive<number[]>([])
const showJcXmItemPicker = ref(false)
const showConclusionPicker = ref(false)
const showStagePicker = ref(false)
const currentRow = ref<any>({})
const stageOptions: Options[] = [
  { label: '首批大货', value: '首批大货' },
  { label: '中试', value: '中试' },
  { label: '包材防护评估', value: '包材防护评估' },
]
const conclusionOptions = [
  { label: 'OK', value: 'OK' },
  { label: '让步接受', value: '让步接受' },
  { label: 'NG', value: 'NG' },
]

const stagePickerValue = computed({
  get: () => form.stage ?? '',
  set: (value: string | number) => {
    form.stage = String(value ?? '')
  },
})

const isOssUrl = (url?: string) => {
  if (!url || typeof url !== 'string')
    return false
  const value = url.trim()
  if (!value)
    return false
  if (/^(?:blob:|file:|data:)/i.test(value))
    return false
  return /^https?:\/\//i.test(value)
}

const parseImageUrls = (value?: unknown): SimpleFileItem[] => {
  if (!value)
    return []
  if (Array.isArray(value)) {
    return value
      .map((item, index) => {
        if (typeof item === 'string')
          return { name: `image-${index + 1}`, url: item.trim() }
        return {
          name: item?.name || `image-${index + 1}`,
          url: String(item?.url || '').trim(),
        }
      })
      .filter(item => isOssUrl(item.url))
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map(item => item.trim())
      .filter(isOssUrl)
      .map((url, index) => ({
        name: `image-${index + 1}`,
        url,
      }))
  }
  return []
}

const toImgsString = (value?: unknown): string =>
  parseImageUrls(value).map(item => item.url).join(',')

const imgsList = computed({
  get: () => parseImageUrls(form.imgs),
  set: (val: SimpleFileItem[]) => {
    form.imgs = toImgsString(val)
  },
})

const showConclusion = (row: any) => {
  currentRow.value = row
  showConclusionPicker.value = true
}
const getConclusionColor = (conclusion: string) => {
  if (conclusion === 'OK')
    return 'var(--wot-success-main)'
  if (conclusion === '让步接受')
    return 'var(--wot-warning-main)'
  if (conclusion === 'NG')
    return 'var(--wot-danger-main)'
  return 'var(--wot-text-secondary)'
}
const confirmConclusion = (conclusion: string) => {
  currentRow.value.conclusion = conclusion
  showConclusionPicker.value = false
}
const showItemPicker = () => {
  jcXmItemIds.length = 0
  showJcXmItemPicker.value = true
}
const confirmJcXmItem = (ids: number[]) => {
  const arr = jcXmItemList.filter(i => ids.includes(i.id))
  if (arr && arr[0]) {
    itemArray.length = 0
    for (const item of arr) {
      itemArray.push({
        id: item.id,
        category: item.category,
        label: item.title,
        standard: item.standard,
        method: item.method,
        frequency: item.frequency,
        imgs: parseImageUrls(item.imgs),
        packagingDesc: '',
        conclusion: null,
        nums: null,
        description: '',
        improvement: '',
      })
    }
  }
  showJcXmItemPicker.value = false
}
const loadJcXmItems = async () => {
  const jcXmItems: JcXmItem[] = await http.get('/qc/jcXmItem/all', { type: '3', category: '包装防护' })
  jcXmItemList.length = 0
  jcXmItemList.push(...jcXmItems)
}
const init = async (id: number) => {
  if (!id)
    return
  loading.loading('加载中...')
  try {
    await loadJcXmItems()
    const res: ApiResult<PackagingProtection> = await http.get(`/qc/packagingProtection/${id}`)
    if (res.code === 200 && res.data) {
      const data = res.data
      form.id = data.id
      form.lotNo = data.lotNo || ''
      form.lotCode = data.lotCode || ''
      form.stage = data.stage || ''
      form.imgs = toImgsString(data.imgs || '')
      form.remark = data.remark || ''
      form.status = data.status
      itemArray.length = 0
      if (data.itemArray) {
        try {
          const rows = JSON.parse(data.itemArray)
          if (Array.isArray(rows)) {
            itemArray.push(...rows.map((row: any) => ({
              ...row,
              imgs: parseImageUrls(row?.imgs),
            })))
          }
        }
        catch {
          itemArray.length = 0
        }
      }
    }
  }
  finally {
    loading.close()
  }
}
const submit = async () => {
  if (!form.stage) {
    toast.error('请选择测试阶段')
    return
  }
  btnLoading.value = true
  try {
    const submitItems = itemArray.map(row => ({
      ...row,
      imgs: toImgsString(row.imgs),
    }))
    const params: PackagingProtection = {
      id: form.id,
      lotNo: form.lotNo,
      lotCode: form.lotCode,
      stage: form.stage,
      imgs: toImgsString(form.imgs),
      remark: form.remark,
      itemArray: JSON.stringify(submitItems),
    }
    const res: ApiResult<any> = await http.put('/qc/packagingProtection', params)
    if (res.code === 200) {
      toast.success({
        msg: '修改成功',
        closed() {
          uni.navigateBack().then(() => {
            uni.$emit('refreshMesLotPackaging')
            uni.$emit('refreshMesLot')
          })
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
  <view class="page-wraper">
    <wd-select-picker
      v-model="currentRow.conclusion"
      v-model:visible="showConclusionPicker"
      :columns="conclusionOptions"
      type="radio"
      @confirm="confirmConclusion($event.value)"
    />
    <wd-select-picker
      v-model="jcXmItemIds"
      v-model:visible="showJcXmItemPicker"
      :columns="jcXmItemList"
      label-key="title"
      value-key="id"
      @confirm="confirmJcXmItem($event.value)"
    />
    <wd-select-picker
      v-model="stagePickerValue"
      v-model:visible="showStagePicker"
      type="radio"
      :columns="stageOptions"
    />
    <wd-form :model="form" :title-width="110">
      <wd-form-item title="生产批" prop="lotNo">
        {{ form.lotNo }}
      </wd-form-item>
      <wd-form-item title="物料批" prop="lotCode">
        {{ form.lotCode }}
      </wd-form-item>
      <wd-form-item
        title="测试阶段"
        prop="stage"
        is-link
        :value="form.stage"
        @click="showStagePicker = true"
      />
    </wd-form>

    <view class="table-toolbar">
      <wd-icon name="plus-circle" size="24px" color="var(--wot-success-main)" @click="showItemPicker" />
    </view>

    <wd-table :data="itemArray">
      <wd-table-column prop="label" label="检验项目" align="center" :width="180" />
      <wd-table-column prop="method" label="检验方法" align="center" :width="320">
        <template #value="{ row }">
          <wd-input v-model="row.method" style="width: 300px;" />
        </template>
      </wd-table-column>
      <wd-table-column prop="standard" label="判定标准" align="center" :width="320">
        <template #value="{ row }">
          {{ row.standard }}
        </template>
      </wd-table-column>
      <wd-table-column prop="imgs" label="包装方式图片" align="center" :width="360">
        <template #value="{ row }">
          <image-upload v-model="row.imgs" />
        </template>
      </wd-table-column>
      <wd-table-column prop="packagingDesc" label="包装方式描述" align="center" :width="280">
        <template #value="{ row }">
          <wd-input v-model="row.packagingDesc" />
        </template>
      </wd-table-column>
      <wd-table-column prop="nums" label="检验数量" align="center" :width="120">
        <template #value="{ row }">
          <wd-input v-model="row.nums" type="number" />
        </template>
      </wd-table-column>
      <wd-table-column prop="description" label="测试结果" align="center" :width="280">
        <template #value="{ row }">
          <textarea v-model="row.description" />
        </template>
      </wd-table-column>
      <wd-table-column prop="conclusion" label="结论" align="center" :width="120">
        <template #value="{ row }">
          <view @click="showConclusion(row)">
            <text v-if="row.conclusion" :style="{ color: getConclusionColor(row.conclusion) }">
              {{ row.conclusion }}
            </text>
            <text v-else :style="{ color: 'var(--wot-text-secondary)' }">
              请选择
            </text>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="improvement" label="改善意见" align="center" :width="280">
        <template #value="{ row }">
          <wd-input v-model="row.improvement" />
        </template>
      </wd-table-column>
    </wd-table>

    <view class="imgs-panel">
      <view class="imgs-panel__label">
        不良图例
      </view>
      <ImageUpload v-model="imgsList" />
    </view>

    <view class="bottom-btn">
      <wd-button block :loading="btnLoading" @click="submit">
        提交
      </wd-button>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page-wraper {
  min-height: 100vh;
  padding-bottom: 120rpx;
}

.table-toolbar {
  padding: 16rpx 24rpx;
}

.imgs-panel {
  margin: 16rpx 24rpx 24rpx;
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: var(--wot-fill-color-light, #f5f7fa);
  border: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
}

.imgs-panel__label {
  margin-bottom: 12rpx;
  font-size: 26rpx;
  color: var(--wot-text-secondary, #606266);
}

.bottom-btn {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
  background: #fff;
  box-shadow: 0 -4rpx 16rpx rgba(31, 45, 61, 0.08);
}
</style>
