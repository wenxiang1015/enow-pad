<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { SimpleFileItem } from '@/types/common/simpleFileItem'
import type { E10Item } from '@/types/e10/item'
import type { SysHrUser } from '@/types/hr/sysHrUser'
import type { Stability } from '@/types/rd/stability'
import type { Formula } from '@/types/software/formula'
import { onLoad } from '@dcloudio/uni-app'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { resolvePageQueryId } from '@/utils/pageContext'
import { parseJsonArray } from '@/utils/rd/stabilityRecord'
import http from '@/utils/request'
import { formatDateParam, toDatePickerValue } from '@/utils/tools'

definePage({
  name: 'rdStabilitySave',
  style: {
    navigationBarTitleText: '配方稳定性',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)
const readonly = ref(false)
const files = ref<SimpleFileItem[]>([])
const formulaList = reactive<Formula[]>([])
const userList = ref<SysHrUser[]>([])

const showFactoryPicker = ref(false)
const showFormulaPicker = ref(false)
const showErpPicker = ref(false)
const showPfTypePicker = ref(false)
const showWhetherPicker = ref(false)
const showStandardTypePicker = ref(false)
const showYpFromPicker = ref(false)
const showStabilityStatusPicker = ref(false)
const showJyUserPicker = ref(false)
const showConclusionPicker = ref(false)
const showYpTimePicker = ref(false)
const showStartTimePicker = ref(false)
const showEndTimePicker = ref(false)
const erpCodeList = reactive<E10Item[]>([])

const factoryOptions: Options[] = [
  { label: '宜侬', value: 0 },
  { label: '瀛彩', value: 1 },
]
const pfTypeOptions: Options[] = [
  { label: '乳化(W/O)', value: 0 },
  { label: '乳化(O/W)', value: 1 },
  { label: '洗面奶', value: 2 },
  { label: '卸妆水', value: 3 },
  { label: '爽肤水', value: 4 },
  { label: '单片贴膜类', value: 5 },
  { label: '抽取湿巾类', value: 6 },
  { label: '抽取湿巾类', value: 7 },
  { label: '洗发水', value: 8 },
  { label: '浴洛露', value: 9 },
  { label: '泥膜', value: 10 },
  { label: '磨砂膏', value: 11 },
  { label: '精华液', value: 12 },
  { label: '冻干产品', value: 13 },
  { label: '多相分层', value: 14 },
  { label: '油膏类', value: 15 },
  { label: '气雾剂类', value: 16 },
  { label: '其它', value: 17 },
]
const whetherOptions: Options[] = [
  { label: '是', value: 0 },
  { label: '否', value: 1 },
]
const ypFromOptions: Options[] = [
  { label: '实验室', value: 0 },
  { label: '中试', value: 1 },
  { label: '生产', value: 2 },
  { label: '生技复样', value: 3 },
]
const stabilityStatusOptions: Options[] = [
  { label: '进行中', value: 0 },
  { label: '已完成', value: 1 },
]
const standardTypeOptions: Options[] = [
  { label: '企业标准', value: '0' },
  { label: '客户标准', value: '1' },
]
const conclusionOptions: Options[] = [
  { label: '通过', value: '1' },
  { label: '不通过', value: '2' },
  { label: '让步接收', value: '3' },
]

const form = reactive<Stability>({
  id: undefined,
  customerName: undefined,
  projectNo: '',
  labNo: '',
  formulaId: undefined,
  formulaCode: '',
  productName: '',
  pfType: undefined,
  stabilityNo: '',
  submitOrNote: undefined,
  similarFormula: '',
  stabilityCodeFrom: '',
  relationRemark: '',
  erpNo: '',
  standardType: undefined,
  appearance: '',
  color: '',
  smell: '',
  ph: '',
  viscosityHardness: '',
  centrifugation: '',
  microscopicStructure: '',
  remark: '',
  ypFrom: undefined,
  batchNo: '',
  ypTime: '',
  stabilityStatus: 0,
  createBy: '',
  jyUser: '',
  startTime: '',
  endTime: '',
  conclusion: '',
  remind: '',
  note: '',
  temperatureLabels: '',
  physicalTestLabels: '',
  otherCondition: '',
})

const optionLabel = (options: Options[], value?: string | number | null) => {
  if (value === undefined || value === null || value === '')
    return ''
  const item = options.find(i => String(i.value) === String(value))
  return item?.label || String(value)
}

function unwrapList<T>(res: T[] | ApiResult<T[]>): T[] {
  return Array.isArray(res) ? res : res.data ?? []
}

function toPickerRaw(value: string | number | boolean | (string | number | boolean)[]) {
  return Array.isArray(value) ? value[0] : value
}

function toPickerNumber(value: string | number | boolean | (string | number | boolean)[]): number | undefined {
  const raw = toPickerRaw(value)
  if (raw === '' || raw === null || raw === undefined || raw === false)
    return undefined
  const num = Number(raw)
  return Number.isFinite(num) ? num : undefined
}

function mapFactory(value?: string | number | null): number | undefined {
  if (value === undefined || value === null || value === '')
    return undefined
  if (typeof value === 'number')
    return value
  const text = String(value)
  if (text === '0' || text.includes('宜侬'))
    return 0
  if (text === '1' || text.includes('瀛彩') || text.includes('赢彩'))
    return 1
  const num = Number(text)
  return Number.isFinite(num) ? num : undefined
}

const formulaOptions = computed<Options[]>(() =>
  formulaList
    .filter(item => item.id != null)
    .map(item => ({
      label: item.formulaCode || String(item.id),
      value: item.id as number,
    })),
)

const erpOptions = computed<Options[]>(() =>
  erpCodeList
    .filter(item => item.itemCode)
    .map(item => ({
      label: item.itemCode as string,
      value: item.itemCode as string,
    })),
)

const jyUserOptions = computed<Options[]>(() =>
  userList.value
    .filter(item => item.nickName || item.userName)
    .map(item => ({
      label: item.nickName || item.userName || '',
      value: item.nickName || item.userName || '',
    })),
)

const factoryPickerValue = computed({
  get: () => (form.customerName === undefined || form.customerName === null ? '' : form.customerName),
  set: (value: string | number) => {
    form.customerName = toPickerNumber(value)
  },
})
const formulaPickerValue = computed({
  get: () => (form.formulaId === undefined || form.formulaId === null ? '' : form.formulaId),
  set: (value: string | number) => {
    form.formulaId = toPickerNumber(value)
    void formulaChange(form.formulaId)
  },
})
const erpPickerValue = computed({
  get: () => form.erpNo ?? '',
  set: (value: string | number) => {
    form.erpNo = value == null ? '' : String(value)
  },
})
const pfTypePickerValue = computed({
  get: () => (form.pfType === undefined || form.pfType === null ? '' : form.pfType),
  set: (value: string | number) => {
    form.pfType = toPickerNumber(value)
  },
})
const whetherPickerValue = computed({
  get: () => (form.submitOrNote === undefined || form.submitOrNote === null ? '' : form.submitOrNote),
  set: (value: string | number) => {
    form.submitOrNote = toPickerNumber(value)
  },
})
const standardTypePickerValue = computed({
  get: () => form.standardType ?? '',
  set: (value: string | number) => {
    form.standardType = value === '' || value == null ? undefined : String(value)
  },
})
const ypFromPickerValue = computed({
  get: () => (form.ypFrom === undefined || form.ypFrom === null ? '' : form.ypFrom),
  set: (value: string | number) => {
    form.ypFrom = toPickerNumber(value)
  },
})
const stabilityStatusPickerValue = computed({
  get: () => (form.stabilityStatus === undefined || form.stabilityStatus === null ? '' : form.stabilityStatus),
  set: (value: string | number) => {
    form.stabilityStatus = toPickerNumber(value)
  },
})
const jyUserPickerValue = computed({
  get: () => form.jyUser ?? '',
  set: (value: string | number) => {
    form.jyUser = value == null ? '' : String(value)
  },
})
const conclusionPickerValue = computed({
  get: () => form.conclusion ?? '',
  set: (value: string | number) => {
    form.conclusion = value == null ? '' : String(value)
  },
})
const ypTimePickerValue = computed({
  get: (): string | number => form.ypTime ?? '',
  set: (value: string | number | (string | number)[]) => {
    form.ypTime = Array.isArray(value) ? String(value[0] ?? '') : value
  },
})
const startTimePickerValue = computed({
  get: (): string | number => form.startTime ?? '',
  set: (value: string | number | (string | number)[]) => {
    form.startTime = Array.isArray(value) ? String(value[0] ?? '') : value
  },
})
const endTimePickerValue = computed({
  get: (): string | number => form.endTime ?? '',
  set: (value: string | number | (string | number)[]) => {
    form.endTime = Array.isArray(value) ? String(value[0] ?? '') : value
  },
})

const factoryText = computed(() => optionLabel(factoryOptions, form.customerName) || '请选择')
const formulaText = computed(() => optionLabel(formulaOptions.value, form.formulaId) || form.formulaCode || '请选择')
const erpText = computed(() => optionLabel(erpOptions.value, form.erpNo) || form.erpNo || '请选择')
const pfTypeText = computed(() => optionLabel(pfTypeOptions, form.pfType) || '请选择')
const whetherText = computed(() => optionLabel(whetherOptions, form.submitOrNote) || '请选择')
const standardTypeText = computed(() => optionLabel(standardTypeOptions, form.standardType) || '请选择')
const ypFromText = computed(() => optionLabel(ypFromOptions, form.ypFrom) || '请选择')
const stabilityStatusText = computed(() => optionLabel(stabilityStatusOptions, form.stabilityStatus) || '请选择')
const jyUserText = computed(() => form.jyUser || '请选择')
const conclusionText = computed(() => optionLabel(conclusionOptions, form.conclusion) || '请选择')
const ypTimeText = computed(() => formatDateParam(form.ypTime) || '请选择')
const startTimeText = computed(() => formatDateParam(form.startTime) || '请选择')
const endTimeText = computed(() => formatDateParam(form.endTime) || '请选择')

const showSnapshot = computed(() =>
  !!(form.temperatureLabels || form.physicalTestLabels || form.otherCondition),
)

const openPicker = (setter: (v: boolean) => void) => {
  if (readonly.value)
    return
  setter(true)
}

const openFormulaPicker = () => {
  if (readonly.value)
    return
  if (!formulaList.length) {
    toast.warning('请先根据实验室编码查询配方')
    return
  }
  showFormulaPicker.value = true
}

const openErpPicker = () => {
  if (readonly.value)
    return
  if (!erpCodeList.length) {
    toast.warning('请先根据实验室编码查询erp编码')
    return
  }
  showErpPicker.value = true
}

const applyErpCodeList = (itemList: E10Item[], fillErp: boolean) => {
  erpCodeList.length = 0
  erpCodeList.push(...itemList.filter(i => i && i.itemCode))
  if (!fillErp)
    return
  if (erpCodeList.length === 1) {
    form.erpNo = erpCodeList[0].itemCode || ''
    return
  }
  const codes = erpCodeList.map(i => i.itemCode)
  if (!codes.includes(form.erpNo || ''))
    form.erpNo = ''
}

const loadUserList = async () => {
  const res = await http.get<SysHrUser[] | ApiResult<SysHrUser[]>>(
    '/hr/user/allIncumbency',
    {},
    { skipLoading: true },
  )
  userList.value = unwrapList(res)
}

const searchFormulaList = async (openPickerAfter = true) => {
  const laboratoryCode = (form.labNo || '').trim()
  if (!laboratoryCode) {
    formulaList.length = 0
    erpCodeList.length = 0
    if (openPickerAfter)
      toast.warning('请输入实验室编码')
    return
  }
  const [formulaRes, itemRes] = await Promise.all([
    http.get<Formula[] | ApiResult<Formula[]>>('/formula/all', { laboratoryCode }),
    http.get<E10Item[] | ApiResult<E10Item[]>>('/e10/item/all', { shortCut: laboratoryCode }),
  ])
  formulaList.length = 0
  formulaList.push(...unwrapList(formulaRes))
  applyErpCodeList(unwrapList(itemRes), openPickerAfter)
  if (!formulaList.length) {
    if (openPickerAfter)
      toast.warning('未找到对应配方')
    return
  }
  if (openPickerAfter && !readonly.value)
    showFormulaPicker.value = true
}

const formulaChange = async (formulaId?: number) => {
  if (!formulaId)
    return
  const res = await http.get(`/formula/${formulaId}`) as ApiResult<Formula>
  if (res.code !== 200 || !res.data)
    return
  const data = res.data
  form.formulaCode = data.formulaCode || ''
  form.labNo = data.laboratoryCode || form.labNo
  form.productName = data.productName || ''
  form.projectNo = data.projectNo || ''
  const factory = mapFactory(data.customerName)
  if (factory !== undefined)
    form.customerName = factory
}

const reset = () => {
  Object.assign(form, {
    id: undefined,
    customerName: undefined,
    projectNo: '',
    labNo: '',
    formulaId: undefined,
    formulaCode: '',
    productName: '',
    pfType: undefined,
    stabilityNo: '',
    submitOrNote: undefined,
    similarFormula: '',
    stabilityCodeFrom: '',
    relationRemark: '',
    erpNo: '',
    standardType: undefined,
    appearance: '',
    color: '',
    smell: '',
    ph: '',
    viscosityHardness: '',
    centrifugation: '',
    microscopicStructure: '',
    remark: '',
    ypFrom: undefined,
    batchNo: '',
    ypTime: '',
    stabilityStatus: 0,
    createBy: '',
    jyUser: '',
    startTime: '',
    endTime: '',
    conclusion: '',
    remind: '',
    note: '',
    temperatureLabels: '',
    physicalTestLabels: '',
    otherCondition: '',
  })
  files.value = []
  formulaList.length = 0
  erpCodeList.length = 0
}

const init = async (id: number) => {
  loading.loading('加载中...')
  try {
    const res = await http.get(`/rd/stability/${id}`) as ApiResult<Stability>
    if (res.code !== 200 || !res.data) {
      toast.error(res.msg || '加载失败')
      return
    }
    Object.assign(form, res.data)
    form.ypTime = toDatePickerValue(res.data.ypTime) as string
    form.startTime = toDatePickerValue(res.data.startTime) as string
    form.endTime = toDatePickerValue(res.data.endTime) as string
    files.value = parseJsonArray<SimpleFileItem>(res.data.files)
    if (form.labNo)
      await searchFormulaList(false)
  }
  finally {
    loading.close()
  }
}

const validate = () => {
  if (form.customerName === undefined || form.customerName === null) {
    toast.warning('请选择工厂')
    return false
  }
  if (!form.standardType) {
    toast.warning('请选择标准类型')
    return false
  }
  if (form.ypFrom === undefined || form.ypFrom === null) {
    toast.warning('请选择样品来源')
    return false
  }
  if (!String(form.batchNo || '').trim()) {
    toast.warning('请输入批号')
    return false
  }
  if (!formatDateParam(form.ypTime)) {
    toast.warning('请选择样品配制时间')
    return false
  }
  if (form.stabilityStatus === undefined || form.stabilityStatus === null) {
    toast.warning('请选择稳定性测试状态')
    return false
  }
  if (!form.conclusion) {
    toast.warning('请选择结论')
    return false
  }
  return true
}

const submit = async () => {
  if (readonly.value)
    return
  if (!validate())
    return

  btnLoading.value = true
  try {
    const payload: Stability = {
      ...form,
      ypTime: formatDateParam(form.ypTime) || undefined,
      startTime: formatDateParam(form.startTime) || undefined,
      endTime: formatDateParam(form.endTime) || undefined,
      files: JSON.stringify(files.value),
    }
    const res = (form.id
      ? await http.put('/rd/stability', payload)
      : await http.post('/rd/stability', payload)) as ApiResult<unknown>
    if (res.code === 200) {
      toast.success({
        msg: form.id ? '修改成功' : '新增成功',
        closed() {
          uni.$emit('refreshRdStability')
          uni.$emit('refreshRdStabilityRecord')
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

onLoad(async (options) => {
  readonly.value = String(options?.readonly || '') === '1'
  await loadUserList()
  const id = resolvePageQueryId(options as Record<string, unknown>)
  if (id) {
    uni.setNavigationBarTitle({
      title: readonly.value ? '查看配方稳定性' : '修改配方稳定性',
    })
    await init(id)
  }
  else {
    reset()
    uni.setNavigationBarTitle({ title: '添加配方稳定性' })
  }
})
</script>

<template>
  <wd-select-picker
    v-model="factoryPickerValue"
    v-model:visible="showFactoryPicker"
    type="radio"
    :columns="factoryOptions"
  />
  <wd-select-picker
    v-model="formulaPickerValue"
    v-model:visible="showFormulaPicker"
    type="radio"
    filterable
    filter-placeholder="搜索配方编码"
    :columns="formulaOptions"
  />
  <wd-select-picker
    v-model="erpPickerValue"
    v-model:visible="showErpPicker"
    type="radio"
    filterable
    filter-placeholder="搜索erp编码"
    :columns="erpOptions"
  />
  <wd-select-picker
    v-model="pfTypePickerValue"
    v-model:visible="showPfTypePicker"
    type="radio"
    :columns="pfTypeOptions"
  />
  <wd-select-picker
    v-model="whetherPickerValue"
    v-model:visible="showWhetherPicker"
    type="radio"
    :columns="whetherOptions"
  />
  <wd-select-picker
    v-model="standardTypePickerValue"
    v-model:visible="showStandardTypePicker"
    type="radio"
    :columns="standardTypeOptions"
  />
  <wd-select-picker
    v-model="ypFromPickerValue"
    v-model:visible="showYpFromPicker"
    type="radio"
    :columns="ypFromOptions"
  />
  <wd-select-picker
    v-model="stabilityStatusPickerValue"
    v-model:visible="showStabilityStatusPicker"
    type="radio"
    :columns="stabilityStatusOptions"
  />
  <wd-select-picker
    v-model="jyUserPickerValue"
    v-model:visible="showJyUserPicker"
    type="radio"
    filterable
    filter-placeholder="搜索检验员"
    :columns="jyUserOptions"
  />
  <wd-select-picker
    v-model="conclusionPickerValue"
    v-model:visible="showConclusionPicker"
    type="radio"
    :columns="conclusionOptions"
  />
  <wd-datetime-picker
    v-model="ypTimePickerValue"
    v-model:visible="showYpTimePicker"
    type="date"
  />
  <wd-datetime-picker
    v-model="startTimePickerValue"
    v-model:visible="showStartTimePicker"
    type="date"
  />
  <wd-datetime-picker
    v-model="endTimePickerValue"
    v-model:visible="showEndTimePicker"
    type="date"
  />

  <view class="page-rd-stability-save">
    <view class="section-title">
      项目信息
    </view>
    <wd-form :model="form" :title-width="120">
      <wd-form-item title="实验室编码" prop="labNo">
        <view class="field-with-action">
          <wd-input v-model="form.labNo" :disabled="readonly" clearable placeholder="请输入实验室编码" />
          <wd-button size="small" :disabled="readonly" @click="searchFormulaList(true)">
            查询
          </wd-button>
        </view>
      </wd-form-item>
      <wd-form-item
        title="关联配方"
        prop="formulaId"
        is-link
        :value="formulaText"
        @click="openFormulaPicker"
      />
      <wd-form-item title="项目号" prop="projectNo">
        {{ form.projectNo || '-' }}
      </wd-form-item>
      <wd-form-item
        title="工厂"
        prop="customerName"
        required
        is-link
        :value="factoryText"
        @click="openPicker((v) => showFactoryPicker = v)"
      />
      <wd-form-item title="产品名称" prop="productName">
        <wd-input v-model="form.productName" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item
        title="配方类型"
        prop="pfType"
        is-link
        :value="pfTypeText"
        @click="openPicker((v) => showPfTypePicker = v)"
      />
      <wd-form-item title="组号" prop="stabilityNo">
        <wd-input v-model="form.stabilityNo" :disabled="readonly" clearable />
      </wd-form-item>
    </wd-form>

    <view class="section-title">
      关联信息
    </view>
    <wd-form :model="form" :title-width="120">
      <template v-if="showSnapshot">
        <wd-form-item title="稳定性温度">
          <text class="wrap-text">{{ form.temperatureLabels || '未填写' }}</text>
        </wd-form-item>
        <wd-form-item title="理化测试项目">
          <text class="wrap-text">{{ form.physicalTestLabels || '未填写' }}</text>
        </wd-form-item>
        <wd-form-item title="其他稳定性条件">
          <text class="wrap-text">{{ form.otherCondition || '未填写' }}</text>
        </wd-form-item>
      </template>
      <wd-form-item
        title="是否递交实物测试"
        prop="submitOrNote"
        is-link
        :value="whetherText"
        @click="openPicker((v) => showWhetherPicker = v)"
      />
      <wd-form-item title="相似配方" prop="similarFormula">
        <wd-input v-model="form.similarFormula" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item title="相似配方稳定性编码" prop="stabilityCodeFrom">
        <wd-input v-model="form.stabilityCodeFrom" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item
        title="erp编码"
        prop="erpNo"
        is-link
        :value="erpText"
        @click="openErpPicker"
      />
      <wd-form-item
        title="标准类型"
        prop="standardType"
        required
        is-link
        :value="standardTypeText"
        @click="openPicker((v) => showStandardTypePicker = v)"
      />
      <wd-form-item title="备注" prop="relationRemark">
        <wd-textarea v-model="form.relationRemark" :disabled="readonly" auto-height />
      </wd-form-item>
    </wd-form>

    <view class="section-title">
      外观和理化指标
    </view>
    <wd-form :model="form" :title-width="120">
      <wd-form-item title="T0外观" prop="appearance">
        <wd-input v-model="form.appearance" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item title="T0颜色" prop="color">
        <wd-input v-model="form.color" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item title="T0气味" prop="smell">
        <wd-input v-model="form.smell" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item title="PH" prop="ph">
        <wd-input v-model="form.ph" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item title="黏度/硬度" prop="viscosityHardness">
        <wd-input v-model="form.viscosityHardness" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item title="离心" prop="centrifugation">
        <wd-input v-model="form.centrifugation" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item title="显微镜结构" prop="microscopicStructure">
        <wd-input v-model="form.microscopicStructure" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item title="需重点关注事项" prop="remark">
        <wd-textarea v-model="form.remark" :disabled="readonly" auto-height />
      </wd-form-item>
    </wd-form>

    <view class="section-title">
      样品信息
    </view>
    <wd-form :model="form" :title-width="120">
      <wd-form-item
        title="样品来源"
        prop="ypFrom"
        required
        is-link
        :value="ypFromText"
        @click="openPicker((v) => showYpFromPicker = v)"
      />
      <wd-form-item title="批号" prop="batchNo" required>
        <wd-input v-model="form.batchNo" :disabled="readonly" clearable />
      </wd-form-item>
      <wd-form-item
        title="样品配制时间"
        prop="ypTime"
        required
        is-link
        :value="ypTimeText"
        @click="openPicker((v) => showYpTimePicker = v)"
      />
      <wd-form-item
        title="稳定性测试状态"
        prop="stabilityStatus"
        required
        is-link
        :value="stabilityStatusText"
        @click="openPicker((v) => showStabilityStatusPicker = v)"
      />
      <wd-form-item title="创建人" prop="createBy">
        <wd-input v-model="form.createBy" disabled clearable />
      </wd-form-item>
      <wd-form-item
        title="检验员"
        prop="jyUser"
        is-link
        :value="jyUserText"
        @click="openPicker((v) => showJyUserPicker = v)"
      />
      <wd-form-item
        title="开始时间"
        prop="startTime"
        is-link
        :value="startTimeText"
        @click="openPicker((v) => showStartTimePicker = v)"
      />
      <wd-form-item
        title="结束时间"
        prop="endTime"
        is-link
        :value="endTimeText"
        @click="openPicker((v) => showEndTimePicker = v)"
      />
    </wd-form>

    <view class="section-title">
      结论
    </view>
    <wd-form :model="form" :title-width="120">
      <wd-form-item
        title="结论"
        prop="conclusion"
        required
        is-link
        :value="conclusionText"
        @click="openPicker((v) => showConclusionPicker = v)"
      />
      <wd-form-item title="提醒内容" prop="remind">
        <wd-textarea v-model="form.remind" :disabled="readonly" auto-height />
      </wd-form-item>
      <wd-form-item title="备注" prop="note">
        <wd-textarea v-model="form.note" :disabled="readonly" auto-height />
      </wd-form-item>
    </wd-form>

    <view class="section-title">
      附件
    </view>
    <view class="files-panel">
      <FileUpload v-model="files" :readonly="readonly" />
    </view>

    <view v-if="!readonly" class="bottom-btn">
      <wd-button block :loading="btnLoading" @click="submit">
        确定
      </wd-button>
    </view>
  </view>
</template>

<style scoped lang="scss">
.page-rd-stability-save {
  padding: 12px 0 24px;
}

.section-title {
  padding: 12px 16px 4px;
  color: var(--wot-text-main, #17324d);
  font-size: 15px;
  font-weight: 700;
}

.field-with-action {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.wrap-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.files-panel {
  margin: 0 12px 12px;
  padding: 12px;
  border-radius: 8px;
  background: var(--wot-color-white, #fff);
}

.bottom-btn {
  margin-top: 16px;
  padding: 0 16px 24px;
}
</style>
