<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { SysHrUser } from '@/types/hr/sysHrUser'
import type { EquipmentExceptionRecord } from '@/types/production/equipmentExceptionRecord'
import type { ProductionProcessVerification } from '@/types/production/processVerification'
import type { ProductionEquipment } from '@/types/production/productionEquipment'
import type { SopMakeEquipment } from '@/types/sop/sopMakeEquipment'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useAuthStore } from '@/store/authStore'
import { readStorageContext, resolvePageQueryId, resolvePageQueryParam } from '@/utils/pageContext'
import http from '@/utils/request'
import { getOptionsLabel, toDatePickerValue } from '@/utils/tools'

definePage({
  name: 'equipmentExceptionSave',
  style: {
    navigationBarTitleText: '设备异常登记',
  },
})

const SAVE_CONTEXT_KEY = 'equipmentExceptionSaveContext'
/** 机修部门ID */
const MAINTAINER_DEPT_ID = 627

const toast = useGlobalToast()
const loading = useGlobalLoading()
const authStore = useAuthStore()
const btnLoading = ref(false)
const showAbnormalTimePicker = ref(false)
const showNormalTimePicker = ref(false)
const showEquipmentPicker = ref(false)
const showMaintainerPicker = ref(false)
const showEvaluationPicker = ref(false)
const equipmentOptions = ref<Options[]>([])
const maintainerOptions = ref<Options[]>([])
/** 评价选项，value/label 均为中文入库 */
const evaluationOptions: Options[] = [
  { value: '优秀', label: '优秀' },
  { value: '良好', label: '良好' },
  { value: '一般', label: '一般' },
  { value: '较差', label: '较差' },
]
const processContext = reactive<ProductionProcessVerification>({})

const form = reactive<EquipmentExceptionRecord>({
  id: undefined,
  equipmentNo: '',
  lineNo: '',
  lotNo: '',
  itemCode: '',
  itemName: '',
  batchNumber: '',
  lotId: undefined,
  verificationId: undefined,
  abnormalTime: '',
  abnormalReason: '',
  submitter: '',
  normalTime: '',
  maintainer: undefined,
  evaluation: '',
  remark: '',
})

const contextDisplay = computed(() => ({
  lineNo: form.lineNo || processContext.equipmentNo || '-',
  lotNo: processContext.lotNo || form.lotNo || '-',
  itemCode: processContext.itemCode || form.itemCode || '-',
  itemName: processContext.itemName || form.itemName || '-',
  batchNumber: processContext.batchNumber || form.batchNumber || '-',
}))

const equipmentPickerValue = computed({
  get: () => form.equipmentNo ?? '',
  set: (value: string | number) => {
    form.equipmentNo = String(value ?? '')
  },
})

const equipmentText = computed(() => getOptionsLabel(equipmentOptions.value, form.equipmentNo ?? '') || form.equipmentNo || '')

const maintainerPickerValue = computed({
  get: () => (form.maintainer != null ? String(form.maintainer) : ''),
  set: (value: string | number) => {
    form.maintainer = value !== '' && value != null ? Number(value) : undefined
  },
})

const maintainerText = computed(() =>
  getOptionsLabel(maintainerOptions.value, form.maintainer != null ? String(form.maintainer) : '')
  || (form.maintainer != null ? String(form.maintainer) : ''),
)

const evaluationPickerValue = computed({
  get: () => form.evaluation ?? '',
  set: (value: string | number) => {
    form.evaluation = String(value ?? '')
  },
})

const evaluationText = computed(() =>
  getOptionsLabel(evaluationOptions, form.evaluation ?? '') || form.evaluation || '',
)

const formatDateTimeDisplay = (value?: string | number) => {
  if (!value)
    return ''
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : String(value)
}

const abnormalTimePickerValue = computed({
  get: (): string | number => form.abnormalTime ?? '',
  set: (value: string | number | (string | number)[]) => {
    form.abnormalTime = Array.isArray(value) ? value[0] : value
  },
})

const normalTimePickerValue = computed({
  get: (): string | number => form.normalTime ?? '',
  set: (value: string | number | (string | number)[]) => {
    form.normalTime = Array.isArray(value) ? value[0] : value
  },
})

const abnormalTimeText = computed(() => formatDateTimeDisplay(form.abnormalTime))
const normalTimeText = computed(() => formatDateTimeDisplay(form.normalTime))

function unwrapList<T>(res: T[] | ApiResult<T[]>): T[] {
  return Array.isArray(res) ? res : res.data ?? []
}

const resolveItemCode = () => String(form.itemCode || processContext.itemCode || '').trim()

/** 品号以 5 或 95 开头时使用配制设备，否则使用生产设备 */
const isProductionItemCode = (itemCode: string) => !(itemCode.startsWith('5') || itemCode.startsWith('95'))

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

const applyRecordContext = (data: EquipmentExceptionRecord) => {
  form.lineNo = data.lineNo || ''
  form.lotNo = data.lotNo || ''
  form.itemCode = data.itemCode || ''
  form.itemName = data.itemName || ''
  form.batchNumber = data.batchNumber || ''
  form.lotId = data.lotId
  form.verificationId = data.verificationId
  form.equipmentNo = data.equipmentNo || ''
}

const applyVerificationContext = (item: ProductionProcessVerification) => {
  Object.assign(processContext, item)
  form.lineNo = item.equipmentNo || ''
  form.lotNo = item.lotNo || ''
  form.itemCode = item.itemCode || ''
  form.itemName = item.itemName || ''
  form.batchNumber = item.batchNumber || ''
  form.lotId = item.lotId
  form.verificationId = item.id
}

const loadEquipmentOptions = async () => {
  const itemCode = resolveItemCode()
  try {
    if (isProductionItemCode(itemCode)) {
      const res = await http.get<ProductionEquipment[] | ApiResult<ProductionEquipment[]>>(
        '/production/equipment/allBase',
        {},
        { skipLoading: true },
      )
      equipmentOptions.value = unwrapList(res)
        .filter(item => item.code || item.assetCode)
        .map(item => ({
          value: String(item.assetCode || item.code),
          label: `${item.name || ''}(${item.code || item.assetCode || ''})`,
        }))
      return
    }

    const res = await http.get<SopMakeEquipment[] | ApiResult<SopMakeEquipment[]>>(
      '/sop/makeEquipment/all',
      {},
      { skipLoading: true },
    )
    equipmentOptions.value = unwrapList(res)
      .filter(item => item.equipmentNo)
      .map(item => ({
        value: String(item.equipmentNo),
        label: `${item.equipmentName || ''}(${item.equipmentNo})`,
      }))
  }
  catch (err) {
    console.error('[equipmentException save] load equipment failed', err)
    toast.error('加载生产设备失败')
  }
}

const openEquipmentPicker = async () => {
  await loadEquipmentOptions()
  showEquipmentPicker.value = true
}

const openNormalTimePicker = () => {
  if (!form.normalTime)
    form.normalTime = Date.now()
  showNormalTimePicker.value = true
}

const loadMaintainerOptions = async () => {
  try {
    const params: Record<string, unknown> = {}
    if (MAINTAINER_DEPT_ID)
      params.deptId = MAINTAINER_DEPT_ID

    const res = await http.get<SysHrUser[] | ApiResult<SysHrUser[]>>(
      '/hr/user/allIncumbency',
      params,
      { skipLoading: true },
    )
    const list = Array.isArray(res) ? res : res.data ?? []
    maintainerOptions.value = list
      .filter(item => item.userId)
      .map(item => ({
        value: String(item.userId),
        label: item.nickName || item.userName || String(item.userId),
      }))
  }
  catch (err) {
    console.error('[equipmentException save] load maintainer failed', err)
    toast.error('加载机修人员失败')
  }
}

const initContext = async (item: ProductionProcessVerification) => {
  applyVerificationContext(item)
  if (!form.abnormalTime)
    form.abnormalTime = Date.now()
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
      form.abnormalReason = data.abnormalReason || ''
      form.submitter = data.submitter || ''
      form.maintainer = data.maintainer
      form.evaluation = data.evaluation || ''
      form.remark = data.remark || ''
      form.abnormalTime = toDatePickerValue(data.abnormalTime)
      form.normalTime = toDatePickerValue(data.normalTime)
      applyRecordContext(data)
    }
  }
  finally {
    loading.close()
  }
}

const loadVerificationById = async (id: number) => {
  try {
    const res = await http.get<ApiResult<ProductionProcessVerification>>(`/production/verification/${id}`)
    if (res.code === 200 && res.data)
      await initContext(res.data)
    else
      toast.error(res.msg || '加载生产过程信息失败')
  }
  catch (err) {
    console.error('[equipmentException save] load verification failed', err)
    toast.error('加载生产过程信息失败')
  }
}

const bootstrapPage = async (options?: Record<string, unknown>) => {
  await loadMaintainerOptions()

  const recordId = resolvePageQueryId(options)
  if (recordId) {
    await init(recordId)
    await loadEquipmentOptions()
    return
  }

  const cached = readStorageContext<ProductionProcessVerification>(SAVE_CONTEXT_KEY)
  if (cached?.id) {
    await initContext(cached)
    await loadEquipmentOptions()
    return
  }

  const verificationId = resolvePageQueryParam(options, 'verificationId')
  if (verificationId) {
    await loadVerificationById(verificationId)
    await loadEquipmentOptions()
  }
}

const submit = async () => {
  if (!form.equipmentNo?.trim()) {
    toast.error('请选择生产设备')
    return
  }
  if (!form.abnormalReason?.trim()) {
    toast.error('请填写异常描述')
    return
  }
  if (!form.verificationId) {
    toast.error('缺少班次报工信息，请从生产过程进入')
    return
  }
  const nickName = String(authStore.user?.nickName ?? '').trim()
  if (!nickName) {
    toast.error('用户信息异常，请重新登录')
    return
  }

  btnLoading.value = true
  try {
    const payload: EquipmentExceptionRecord = {
      id: form.id,
      equipmentNo: form.equipmentNo.trim(),
      lotId: form.lotId,
      verificationId: form.verificationId,
      abnormalTime: formatDateTimeParam(form.abnormalTime),
      abnormalReason: form.abnormalReason.trim(),
      submitter: form.submitter || nickName,
      normalTime: formatDateTimeParam(form.normalTime),
      maintainer: form.maintainer,
      evaluation: form.evaluation || undefined,
      remark: form.remark,
    }
    const res: ApiResult<unknown> = form.id
      ? await http.put('/sc/equipmentExceptionRecord/update', payload)
      : await http.post('/sc/equipmentExceptionRecord/insert', payload)

    if (res.code === 200) {
      toast.success({
        msg: form.id ? '修改成功' : '新增成功',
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
  eventChannel?.on('initContext', initContext)

  void bootstrapPage(options as Record<string, unknown>)
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel?.off('initContext', initContext)
  eventChannel = null
})
</script>

<template>
  <wd-datetime-picker
    v-model="abnormalTimePickerValue"
    v-model:visible="showAbnormalTimePicker"
    type="datetime"
  />
  <wd-datetime-picker
    v-model="normalTimePickerValue"
    v-model:visible="showNormalTimePicker"
    type="datetime"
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
    v-model="maintainerPickerValue"
    v-model:visible="showMaintainerPicker"
    type="radio"
    filterable
    filter-placeholder="搜索机修人员"
    :columns="maintainerOptions"
  />
  <wd-select-picker
    v-model="evaluationPickerValue"
    v-model:visible="showEvaluationPicker"
    type="radio"
    :columns="evaluationOptions"
  />

  <wd-form :model="form" :title-width="110">
    <wd-form-item title="生产线">
      {{ contextDisplay.lineNo }}
    </wd-form-item>
    <wd-form-item title="生产批">
      {{ contextDisplay.lotNo }}
    </wd-form-item>
    <wd-form-item title="品号">
      {{ contextDisplay.itemCode }}
    </wd-form-item>
    <wd-form-item title="品名">
      {{ contextDisplay.itemName }}
    </wd-form-item>
    <wd-form-item title="批号">
      {{ contextDisplay.batchNumber }}
    </wd-form-item>
    <wd-form-item
      title="生产设备"
      prop="equipmentNo"
      is-link
      :value="equipmentText"
      @click="openEquipmentPicker"
    />
    <wd-form-item
      title="提报时间"
      prop="abnormalTime"
      is-link
      :value="abnormalTimeText"
      @click="showAbnormalTimePicker = true"
    />
    <wd-form-item title="异常描述" prop="abnormalReason">
      <wd-textarea v-model="form.abnormalReason" placeholder="请输入异常描述" />
    </wd-form-item>
    <wd-form-item v-if="form.submitter" title="提报人">
      {{ form.submitter }}
    </wd-form-item>
    <wd-form-item
      title="设备正常时间"
      prop="normalTime"
      is-link
      :value="normalTimeText"
      @click="openNormalTimePicker"
    />
    <wd-form-item
      title="机修"
      prop="maintainer"
      is-link
      :value="maintainerText"
      @click="showMaintainerPicker = true"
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
      提交
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.bottom-btn {
  margin-top: 40rpx;
  padding: 0 24rpx 40rpx;
}
</style>
