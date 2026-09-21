<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { EquipmentExceptionRecord } from '@/types/production/equipmentExceptionRecord'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { resolvePageQueryId } from '@/utils/pageContext'
import http from '@/utils/request'
import { getOptionsLabel, toDatePickerValue } from '@/utils/tools'

definePage({
  name: 'equipmentExceptionEvaluate',
  style: {
    navigationBarTitleText: '异常评价',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)
const showNormalTimePicker = ref(false)
const showEvaluationPicker = ref(false)

/** 评价选项，value/label 均为中文文案 */
const evaluationOptions: Options[] = [
  { value: '优秀', label: '优秀' },
  { value: '良好', label: '良好' },
  { value: '一般', label: '一般' },
  { value: '较差', label: '较差' },
]

const form = reactive<EquipmentExceptionRecord>({
  id: undefined,
  equipmentNo: '',
  lineNo: '',
  lotNo: '',
  itemCode: '',
  itemName: '',
  batchNumber: '',
  type: '',
  personNums: undefined,
  abnormalTime: '',
  abnormalReason: '',
  submitter: '',
  normalTime: '',
  evaluation: '',
  remark: '',
})

const typeText = computed(() =>
  getDictLabel('equipment_exception_type', String(form.type ?? '')) || form.type || '-',
)

const formatDateTimeDisplay = (value?: string | number) => {
  if (!value)
    return ''
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : String(value)
}

const formatDateTimeParam = (value: string | number | undefined | null) => {
  if (value === undefined || value === null || value === '')
    return ''
  if (typeof value === 'number')
    return dayjs(value).format('YYYY-MM-DD HH:mm:ss')
  const str = String(value).trim()
  if (/^\d+$/.test(str)) {
    const num = Number(str)
    const ms = str.length <= 10 ? num * 1000 : num
    return dayjs(ms).format('YYYY-MM-DD HH:mm:ss')
  }
  return str
}

const normalTimePickerValue = computed({
  get: (): string | number => form.normalTime ?? '',
  set: (value: string | number | (string | number)[]) => {
    form.normalTime = Array.isArray(value) ? value[0] : value
  },
})

const evaluationPickerValue = computed({
  get: () => form.evaluation ?? '',
  set: (value: string | number) => {
    form.evaluation = String(value ?? '')
  },
})

const normalTimeText = computed(() => formatDateTimeDisplay(form.normalTime))
const evaluationText = computed(() =>
  getOptionsLabel(evaluationOptions, form.evaluation ?? '') || form.evaluation || '',
)
const abnormalTimeText = computed(() => formatDateTimeDisplay(form.abnormalTime) || '-')

const openNormalTimePicker = () => {
  if (!form.normalTime)
    form.normalTime = Date.now()
  showNormalTimePicker.value = true
}

const init = async (id: number) => {
  if (!id)
    return
  loading.loading('加载中...')
  try {
    const res = await http.get<ApiResult<EquipmentExceptionRecord>>(`/sc/equipmentExceptionRecord/${id}`)
    if (res.code === 200 && res.data) {
      const data = res.data
      form.id = data.id
      form.equipmentNo = data.equipmentNo || ''
      form.lineNo = data.lineNo || ''
      form.lotNo = data.lotNo || ''
      form.itemCode = data.itemCode || ''
      form.itemName = data.itemName || ''
      form.batchNumber = data.batchNumber || ''
      form.type = data.type || ''
      form.personNums = data.personNums
      form.abnormalReason = data.abnormalReason || ''
      form.submitter = data.submitter || ''
      form.evaluation = data.evaluation || ''
      form.remark = data.remark || ''
      form.abnormalTime = toDatePickerValue(data.abnormalTime)
      form.normalTime = toDatePickerValue(data.normalTime) || Date.now()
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
  if (!form.id) {
    toast.error('缺少记录信息')
    return
  }
  if (!form.normalTime) {
    toast.error('请选择设备正常时间')
    return
  }
  if (!form.evaluation?.trim()) {
    toast.error('请选择评价')
    return
  }

  btnLoading.value = true
  try {
    const payload: EquipmentExceptionRecord = {
      id: form.id,
      normalTime: formatDateTimeParam(form.normalTime),
      evaluation: form.evaluation.trim(),
      remark: form.remark,
    }
    const res: ApiResult<unknown> = await http.put('/sc/equipmentExceptionRecord/update', payload)
    if (res.code === 200) {
      toast.success({
        msg: '评价成功',
        closed() {
          uni.navigateBack().then(() => {
            uni.$emit('refreshEquipmentException')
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

onLoad((options) => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)

  void (async () => {
    await ensureDictData()
    const recordId = resolvePageQueryId(options as Record<string, unknown>)
    if (recordId)
      await init(recordId)
  })()
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel = null
})
</script>

<template>
  <wd-datetime-picker
    v-model="normalTimePickerValue"
    v-model:visible="showNormalTimePicker"
    type="datetime"
  />
  <wd-select-picker
    v-model="evaluationPickerValue"
    v-model:visible="showEvaluationPicker"
    type="radio"
    :columns="evaluationOptions"
  />

  <wd-form :model="form" :title-width="110">
    <wd-form-item title="生产线">
      {{ form.lineNo || '-' }}
    </wd-form-item>
    <wd-form-item title="生产批">
      {{ form.lotNo || '-' }}
    </wd-form-item>
    <wd-form-item title="品号">
      {{ form.itemCode || '-' }}
    </wd-form-item>
    <wd-form-item title="品名">
      {{ form.itemName || '-' }}
    </wd-form-item>
    <wd-form-item title="批号">
      {{ form.batchNumber || '-' }}
    </wd-form-item>
    <wd-form-item title="生产设备">
      {{ form.equipmentNo || '-' }}
    </wd-form-item>
    <wd-form-item title="异常类型">
      {{ typeText }}
    </wd-form-item>
    <wd-form-item title="涉及人数">
      {{ form.personNums ?? '-' }}
    </wd-form-item>
    <wd-form-item title="提报时间">
      {{ abnormalTimeText }}
    </wd-form-item>
    <wd-form-item title="异常描述">
      {{ form.abnormalReason || '-' }}
    </wd-form-item>
    <wd-form-item title="提报人">
      {{ form.submitter || '-' }}
    </wd-form-item>
    <wd-form-item
      title="设备正常时间"
      prop="normalTime"
      is-link
      :value="normalTimeText"
      @click="openNormalTimePicker"
    />
    <wd-form-item
      title="评价"
      prop="evaluation"
      is-link
      :value="evaluationText"
      @click="showEvaluationPicker = true"
    />
    <wd-form-item title="评语" prop="remark">
      <wd-textarea v-model="form.remark" placeholder="请输入评语" />
    </wd-form-item>
  </wd-form>

  <view class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submit">
      提交评价
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.bottom-btn {
  margin-top: 40rpx;
  padding: 0 24rpx 40rpx;
}
</style>
