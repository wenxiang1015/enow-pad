<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { WeightEquipment, WeightEquipmentItem } from '@/types/production/weightEquipment'
import type { WeightLog } from '@/types/production/weightLog'
import type { SysHrUser } from '@/types/hr/sysHrUser'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'
import { formatDateParam, getOptionsLabel, toDatePickerValue } from '@/utils/tools'
import { resolvePageQueryId } from '@/utils/pageContext'

interface WeightDict {
  label: string
  value: string
}

definePage({
  name: 'weightLogSave',
  style: {
    navigationBarTitleText: '称量校准登记',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)
const showWorkDatePicker = ref(false)
const showEquipmentPicker = ref(false)
const showWeightPicker = ref(false)
const showConclusionPicker = ref(false)
const showConfirmerPicker = ref(false)
const equipmentList = reactive<WeightEquipment[]>([])
const weightItemList = reactive<WeightEquipmentItem[]>([])
const confirmerOptions = ref<Options[]>([])
const wgArray = reactive<WeightDict[]>([])
const dataArray = reactive<WeightDict[]>([])

const conclusionOptions: Options[] = [
  { label: '符合', value: '符合' },
  { label: '不符合', value: '不符合' },
  { label: '不涉及', value: '不涉及' },
]

const form = reactive<WeightLog>({
  id: undefined,
  lotNo: '',
  lineNo: '',
  equipmentId: undefined,
  weightNo: '',
  weightValue: undefined,
  workDate: '',
  conclusion: '',
  confirmer: '',
  remark: '',
})

const equipmentOptions = computed<Options[]>(() =>
  equipmentList
    .filter(item => item.id)
    .map(item => ({
      value: String(item.id),
      label: item.code || String(item.id),
    })),
)

const weightOptions = computed<Options[]>(() =>
  weightItemList.map(item => ({
    value: item.code || '',
    label: item.weight != null && item.weight !== ''
      ? `${item.code} (${item.weight}${item.unit || ''})`
      : (item.code || ''),
  })),
)

const equipmentPickerValue = computed({
  get: () => (form.equipmentId != null ? String(form.equipmentId) : ''),
  set: (value: string | number) => {
    const equipmentId = value !== '' && value != null ? Number(value) : undefined
    form.equipmentId = equipmentId
    updateWeightItemsByEquipmentId(equipmentId)
    form.weightNo = ''
    form.weightValue = undefined
  },
})

const weightPickerValue = computed({
  get: () => form.weightNo ?? '',
  set: (value: string | number) => {
    const weightNo = String(value ?? '')
    form.weightNo = weightNo
    if (!weightNo) {
      form.weightValue = undefined
      return
    }
    const item = weightItemList.find(weightItem => weightItem.code === weightNo)
    form.weightValue = item?.weight != null && item.weight !== '' ? Number(item.weight) : undefined
  },
})

const conclusionPickerValue = computed({
  get: () => form.conclusion ?? '',
  set: (value: string | number) => {
    form.conclusion = String(value ?? '')
  },
})

const confirmerPickerValue = computed({
  get: () => form.confirmer ?? '',
  set: (value: string | number) => {
    form.confirmer = String(value ?? '')
  },
})

const workDatePickerValue = computed({
  get: (): string | number => form.workDate ?? '',
  set: (value: string | number | (string | number)[]) => {
    form.workDate = Array.isArray(value) ? value[0] : value
  },
})

const equipmentText = computed(() =>
  getOptionsLabel(equipmentOptions.value, form.equipmentId != null ? String(form.equipmentId) : '') || '-',
)

const weightText = computed(() =>
  getOptionsLabel(weightOptions.value, form.weightNo ?? '') || form.weightNo || '请先选择设备',
)

const conclusionText = computed(() =>
  getOptionsLabel(conclusionOptions, form.conclusion ?? '') || form.conclusion || '',
)

const confirmerText = computed(() =>
  getOptionsLabel(confirmerOptions.value, form.confirmer ?? '') || form.confirmer || '',
)

const workDateText = computed(() => formatDateParam(form.workDate) || '')

const initDictArrays = () => {
  wgArray.splice(0, wgArray.length,
    { label: '清洁检查', value: '' },
    { label: '气泡居中', value: '' },
  )
  dataArray.splice(0, dataArray.length,
    { label: '1', value: '' },
    { label: '2', value: '' },
    { label: '3', value: '' },
    { label: '4', value: '' },
    { label: '5', value: '' },
  )
}

const applyDictArray = (target: WeightDict[], parsed: WeightDict[]) => {
  parsed.forEach((item, index) => {
    if (target[index])
      target[index].value = item.value != null ? String(item.value) : ''
  })
}

const resetForm = () => {
  weightItemList.length = 0
  initDictArrays()
  Object.assign(form, {
    id: undefined,
    lotNo: '',
    lineNo: '',
    equipmentId: undefined,
    weightNo: '',
    weightValue: undefined,
    workDate: '',
    conclusion: '',
    confirmer: '',
    remark: '',
  })
}

const updateWeightItemsByEquipmentId = (equipmentId?: number) => {
  if (!equipmentId) {
    weightItemList.length = 0
    return
  }
  const equipment = equipmentList.find(item => item.id === equipmentId)
  if (!equipment?.itemArray) {
    weightItemList.length = 0
    return
  }
  try {
    weightItemList.splice(0, weightItemList.length, ...JSON.parse(equipment.itemArray))
  }
  catch {
    weightItemList.length = 0
  }
}

const unwrapList = <T>(res: T[] | ApiResult<T[]>) => (Array.isArray(res) ? res : res.data ?? [])

const loadEquipmentList = async () => {
  const res = await http.get<WeightEquipment[] | ApiResult<WeightEquipment[]>>(
    '/production/weightEquipment/all',
    {},
    { skipLoading: true },
  )
  equipmentList.splice(0, equipmentList.length, ...unwrapList(res))
}

const loadUserList = async () => {
  const res = await http.get<SysHrUser[] | ApiResult<SysHrUser[]>>(
    '/hr/user/allIncumbency',
    {},
    { skipLoading: true },
  )
  const list = unwrapList(res)
  confirmerOptions.value = list
    .filter(item => item.nickName || item.userName)
    .map(item => ({
      value: item.nickName || item.userName || '',
      label: item.nickName || item.userName || '',
    }))
}

const loadPageData = async () => {
  await Promise.all([loadEquipmentList(), loadUserList()])
}

const init = async (id: number) => {
  if (!id)
    return
  loading.loading('加载中...')
  try {
    await loadPageData()
    const res = await http.get<ApiResult<WeightLog>>(`/production/weightLog/${id}`)
    if (res.code === 200 && res.data) {
      const data = res.data
      Object.assign(form, {
        id: data.id,
        lotNo: data.lotNo || '',
        lineNo: data.lineNo || '',
        equipmentId: data.equipmentId,
        weightNo: data.weightNo || '',
        weightValue: data.weightValue,
        workDate: toDatePickerValue(data.workDate),
        conclusion: data.conclusion || '',
        confirmer: data.confirmer || '',
        remark: data.remark || '',
      })
      updateWeightItemsByEquipmentId(data.equipmentId ? Number(data.equipmentId) : undefined)
      initDictArrays()
      if (data.wgArray) {
        try {
          applyDictArray(wgArray, JSON.parse(data.wgArray))
        }
        catch {
          // ignore invalid json
        }
      }
      if (data.dataArray) {
        try {
          applyDictArray(dataArray, JSON.parse(data.dataArray))
        }
        catch {
          // ignore invalid json
        }
      }
    }
  }
  finally {
    loading.close()
  }
}

const initItem = (lotNo: string, lineNo?: string) => {
  resetForm()
  form.lotNo = lotNo || ''
  form.lineNo = lineNo || ''
}

const submit = async () => {
  if (!form.equipmentId) {
    toast.error('请选择称量设备')
    return
  }
  if (!form.weightNo?.trim()) {
    toast.error('请选择码码编号')
    return
  }

  btnLoading.value = true
  try {
    const payload: WeightLog = {
      ...form,
      equipmentId: form.equipmentId ? Number(form.equipmentId) : undefined,
      weightValue: form.weightValue !== undefined && form.weightValue !== '' ? Number(form.weightValue) : undefined,
      workDate: formatDateParam(form.workDate),
      wgArray: JSON.stringify(wgArray),
      dataArray: JSON.stringify(dataArray),
    }
    const res: ApiResult<unknown> = form.id
      ? await http.put('/production/weightLog', payload)
      : await http.post('/production/weightLog', payload)

    if (res.code === 200) {
      toast.success({
        msg: form.id ? '修改成功' : '新增成功',
        closed() {
          uni.navigateBack().then(() => {
            uni.$emit('refreshWeightLog')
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

const bootstrapPage = async (options?: Record<string, unknown>) => {
  initDictArrays()
  await loadPageData()

  const recordId = resolvePageQueryId(options)
  if (recordId) {
    await init(recordId)
    return
  }

  const lotNo = String(options?.lotNo ?? '').trim()
  const lineNo = String(options?.lineNo ?? '').trim()
  if (lotNo)
    initItem(lotNo, lineNo)
}

let eventChannel: UniApp.EventChannel | null = null

onLoad((options) => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)
  eventChannel?.on('initItem', initItem)

  void bootstrapPage(options as Record<string, unknown>)
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel?.off('initItem', initItem)
  eventChannel = null
})
</script>

<template>
  <wd-datetime-picker
    v-model="workDatePickerValue"
    v-model:visible="showWorkDatePicker"
    type="date"
  />
  <wd-select-picker
    v-model="equipmentPickerValue"
    v-model:visible="showEquipmentPicker"
    type="radio"
    filterable
    filter-placeholder="搜索设备"
    :columns="equipmentOptions"
  />
  <wd-select-picker
    v-model="weightPickerValue"
    v-model:visible="showWeightPicker"
    type="radio"
    filterable
    filter-placeholder="搜索码码"
    :columns="weightOptions"
  />
  <wd-select-picker
    v-model="conclusionPickerValue"
    v-model:visible="showConclusionPicker"
    type="radio"
    :columns="conclusionOptions"
  />
  <wd-select-picker
    v-model="confirmerPickerValue"
    v-model:visible="showConfirmerPicker"
    type="radio"
    filterable
    filter-placeholder="搜索确认人"
    :columns="confirmerOptions"
  />

  <wd-form :model="form" :title-width="110">
    <wd-form-item title="生产批">
      {{ form.lotNo || '-' }}
    </wd-form-item>
    <wd-form-item title="线号">
      {{ form.lineNo || '-' }}
    </wd-form-item>
    <wd-form-item
      title="称量设备"
      prop="equipmentId"
      is-link
      :value="equipmentText"
      @click="showEquipmentPicker = true"
    />
    <wd-form-item
      title="码码编号"
      prop="weightNo"
      is-link
      :value="weightText"
      @click="form.equipmentId ? (showWeightPicker = true) : toast.error('请先选择设备')"
    />
    <wd-form-item title="码码重量">
      {{ form.weightValue ?? '-' }}
    </wd-form-item>
    <wd-form-item
      title="日期"
      prop="workDate"
      is-link
      :value="workDateText"
      @click="showWorkDatePicker = true"
    />

    <view class="section-block">
      <view class="section-title">
        外观检查
      </view>
      <view v-for="item in wgArray" :key="item.label" class="check-row">
        <text class="check-label">{{ item.label }}</text>
        <view class="check-options">
          <text
            class="check-option"
            :class="{ active: item.value === '√' }"
            @click="item.value = '√'"
          >√</text>
          <text
            class="check-option"
            :class="{ active: item.value === '×' }"
            @click="item.value = '×'"
          >×</text>
        </view>
      </view>
    </view>

    <view class="section-block">
      <view class="section-title">
        校准数据
      </view>
      <view class="data-grid">
        <view v-for="item in dataArray" :key="item.label" class="data-item">
          <text class="data-label">{{ item.label }}</text>
          <wd-input v-model="item.value" type="digit" />
        </view>
      </view>
    </view>

    <wd-form-item
      title="结论"
      prop="conclusion"
      is-link
      :value="conclusionText"
      @click="showConclusionPicker = true"
    />
    <wd-form-item
      title="确认人"
      prop="confirmer"
      is-link
      :value="confirmerText"
      @click="showConfirmerPicker = true"
    />
    <wd-form-item title="备注" prop="remark">
      <wd-textarea v-model="form.remark" placeholder="请输入备注" />
    </wd-form-item>
  </wd-form>

  <view class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submit">
      提交
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.section-block {
  margin-bottom: 24rpx;
  padding: 0 24rpx;
}

.section-title {
  margin-bottom: 16rpx;
  font-size: 28rpx;
  font-weight: 600;
  color: var(--wot-text-primary, #333);
}

.check-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16rpx 0;
  border-bottom: 1rpx solid var(--wot-border-light, #f0f0f0);
}

.check-label {
  font-size: 28rpx;
  color: var(--wot-text-secondary, #666);
}

.check-options {
  display: flex;
  gap: 16rpx;
}

.check-option {
  min-width: 64rpx;
  height: 64rpx;
  line-height: 64rpx;
  text-align: center;
  border: 1rpx solid var(--wot-border-color, #d9d9d9);
  border-radius: 8rpx;
  font-size: 32rpx;
  color: var(--wot-text-secondary, #666);
}

.check-option.active {
  color: var(--wot-theme-color, #1890ff);
  border-color: var(--wot-theme-color, #1890ff);
  background: rgba(24, 144, 255, 0.08);
}

.data-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.data-item {
  width: calc(33.33% - 12rpx);
  min-width: 180rpx;
}

.data-label {
  display: block;
  margin-bottom: 8rpx;
  font-size: 26rpx;
  color: var(--wot-text-secondary, #666);
  text-align: center;
}

.bottom-btn {
  margin-top: 40rpx;
  padding: 0 24rpx 40rpx;
}
</style>
