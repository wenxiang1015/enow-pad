<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { SimpleFileItem } from '@/types/common/simpleFileItem'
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

const toast = useGlobalToast()
const loading = useGlobalLoading()
const authStore = useAuthStore()
const btnLoading = ref(false)
const showAbnormalTimePicker = ref(false)
const showEquipmentPicker = ref(false)
const showTypePicker = ref(false)
const equipmentOptions = ref<Options[]>([])
/** 异常类型：字典 equipment_exception_type */
const DICT_EQUIPMENT_EXCEPTION_TYPE = 'equipment_exception_type'
const typeOptions = ref<Options[]>([])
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
  type: '',
  personNums: undefined,
  imgs: '',
  abnormalTime: '',
  abnormalReason: '',
  submitter: '',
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

const typePickerValue = computed({
  get: () => form.type ?? '',
  set: (value: string | number) => {
    form.type = String(value ?? '')
  },
})

const typeText = computed(() =>
  getOptionsLabel(typeOptions.value, form.type ?? '') || form.type || '',
)

const isOssUrl = (value?: string) => {
  if (!value || typeof value !== 'string')
    return false
  const url = value.trim()
  if (!url || /^(?:blob:|file:|data:)/i.test(url))
    return false
  return /^https?:\/\//i.test(url)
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
    const text = value.trim()
    if (!text)
      return []
    if (text.startsWith('[')) {
      try {
        return parseImageUrls(JSON.parse(text))
      }
      catch {
        // fall through to comma split
      }
    }
    return text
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

const abnormalTimeText = computed(() => formatDateTimeDisplay(form.abnormalTime))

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

const loadTypeOptions = async () => {
  try {
    await ensureDictData()
    typeOptions.value = getDictOptions(DICT_EQUIPMENT_EXCEPTION_TYPE).map(item => ({
      value: String(item.dictValue ?? ''),
      label: String(item.dictLabel ?? ''),
    }))
  }
  catch (err) {
    console.error('[equipmentException save] load type dict failed', err)
    toast.error('加载异常类型失败')
  }
}

const openEquipmentPicker = async () => {
  await loadEquipmentOptions()
  showEquipmentPicker.value = true
}

const matchEquipmentByScanCode = (scanCode: string) => {
  const code = scanCode.replace(/\s+/g, '')
  if (!code)
    return undefined
  return equipmentOptions.value.find((opt) => {
    const value = String(opt.value ?? '').trim()
    const label = String(opt.label ?? '')
    return value === code || label.includes(`(${code})`)
  })
}

const scanSelectEquipment = async () => {
  try {
    await loadEquipmentOptions()
    const res = await uni.scanCode({
      scanType: ['qrCode', 'barCode'],
    })
    const rawCode = String(res?.result || '').trim()
    if (!rawCode) {
      toast.error('未识别到设备编号')
      return
    }
    const matched = matchEquipmentByScanCode(rawCode)
    if (!matched) {
      toast.error('未找到对应设备')
      return
    }
    form.equipmentNo = String(matched.value)
    toast.success(`已选中设备：${matched.label || matched.value}`)
  }
  catch (error: unknown) {
    const errMsg = (error as { errMsg?: string })?.errMsg || ''
    if (errMsg.includes('cancel'))
      return
    toast.error('扫码失败，请重试')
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
      form.type = data.type || ''
      form.personNums = data.personNums
      form.imgs = toImgsString(data.imgs || '')
      form.abnormalTime = toDatePickerValue(data.abnormalTime)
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
  await loadTypeOptions()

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
  if (!form.type?.trim()) {
    toast.error('请选择异常类型')
    return
  }
  if (form.personNums == null || Number.isNaN(Number(form.personNums))) {
    toast.error('请填写涉及人数')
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
      type: form.type.trim(),
      personNums: Number(form.personNums),
      imgs: toImgsString(form.imgs),
      abnormalTime: formatDateTimeParam(form.abnormalTime),
      abnormalReason: form.abnormalReason.trim(),
      submitter: form.submitter || nickName,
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
  <wd-select-picker
    v-model="equipmentPickerValue"
    v-model:visible="showEquipmentPicker"
    type="radio"
    filterable
    filter-placeholder="搜索设备"
    :columns="equipmentOptions"
  />
  <wd-select-picker
    v-model="typePickerValue"
    v-model:visible="showTypePicker"
    type="radio"
    :columns="typeOptions"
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
    <wd-form-item title="生产设备" prop="equipmentNo">
      <view class="equipment-field">
        <view class="equipment-field__main" @click="openEquipmentPicker">
          <text :class="{ 'equipment-field__placeholder': !equipmentText }">
            {{ equipmentText || '请选择' }}
          </text>
          <wd-icon name="arrow-right" />
        </view>
        <wd-icon
          name="scan"
          color="var(--wot-theme-color)"
          @click.stop="scanSelectEquipment"
        />
      </view>
    </wd-form-item>
    <wd-form-item
      title="异常类型"
      prop="type"
      is-link
      :value="typeText"
      @click="showTypePicker = true"
    />
    <wd-form-item title="异常描述" prop="abnormalReason">
      <wd-textarea v-model="form.abnormalReason" placeholder="请输入异常描述" />
    </wd-form-item>
    <wd-form-item title="涉及人数" prop="personNums">
      <wd-input
        v-model="form.personNums"
        type="number"
        placeholder="请输入涉及人数"
      />
    </wd-form-item>
    <wd-form-item
      title="提报时间"
      prop="abnormalTime"
      is-link
      :value="abnormalTimeText"
      @click="showAbnormalTimePicker = true"
    />

    <wd-form-item title="上报图片" prop="imgs">
      <ImageUpload v-model="imgsList" />
    </wd-form-item>
    <wd-form-item v-if="form.submitter" title="提报人">
      {{ form.submitter }}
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

.equipment-field {
  display: flex;
  align-items: center;
  gap: 16rpx;
  width: 100%;
}

.equipment-field__main {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8rpx;
  min-width: 0;
}

.equipment-field__placeholder {
  color: var(--wot-text-secondary, #999);
}
</style>
