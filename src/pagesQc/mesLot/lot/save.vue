<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { E10Item } from '@/types/e10/e10Item'
import type { LotRule } from '@/types/production/lotRule'
import type { LotRuleItem } from '@/types/production/lotRuleItem'
import type { MesLot } from '@/types/production/mesLot'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { CpStandard } from '@/types/qc/cpStandard'
import type { E10Lot } from '@/types/qc/e10Lot'
import { zodAdapter } from '@wot-ui/ui'
import { z } from 'zod'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  buildLotRuleDescription,
  buildLotRulePreviewText,
  parseLotRuleItems,
} from '@/utils/production/lotRuleValidate'
import {
  buildE10CodeFromLotNo,
  MB005_OPTIONS,
  validateLotNoFormat,
} from '@/utils/qc/e10LotFormat'
import http from '@/utils/request'

definePage({
  name: 'mesLotLotSave',
  style: {
    navigationBarTitleText: '物料批登记',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)
const gzlTypeOptions = [
  { label: '只填净重', value: '0' },
  { label: '净重+瓶重(毛重系统计算)', value: '1' },
  { label: '瓶重+毛重(净重系统计算)', value: '2' },
]
const showGzlTypePicker = ref(false)
const showItemCodePicker = ref(false)
const showMb005Picker = ref(false)
const mb005Options = MB005_OPTIONS
const productNo = ref('')
const itemCodeOptions = ref<{ label: string, value: string }[]>([])
const currentMesLot = reactive<MesLot>({})
const needItemCode = computed(() => currentMesLot.mb005 === '102')
type UnsavedFieldKey = 'wgNums' | 'gnNums' | 'qbCount' | 'requirements'
const unsavedFields = reactive<Record<UnsavedFieldKey, boolean>>({
  wgNums: false,
  gnNums: false,
  qbCount: false,
  requirements: false,
})
const hasUnsavedDefaults = computed(() => Object.values(unsavedFields).some(Boolean))
const resetUnsavedFields = () => {
  unsavedFields.wgNums = false
  unsavedFields.gnNums = false
  unsavedFields.qbCount = false
  unsavedFields.requirements = false
}
const markUnsavedDefault = (field: UnsavedFieldKey) => {
  unsavedFields[field] = true
}
const clearUnsavedFlag = (field: UnsavedFieldKey) => {
  unsavedFields[field] = false
}
type PickerModelValue = string | number | boolean | (string | number | boolean)[]
type E10LotForm = E10Lot & { gzlType: PickerModelValue }
const form = reactive<E10LotForm>({
  id: undefined,
  lotNo: '',
  lotCode: '',
  itemCode: '',
  wgNums: undefined,
  gnNums: undefined,
  opNo: '',
  gzlType: '0',
  gzlCount: 10,
  qbCount: undefined,
  requirements: '',
  remark: '',
  customerId: undefined,
  mb005: '',
  e10Code: '',
})
const formRef = ref()
const itemArray = reactive<any[]>([])
const lotRule = reactive<{ data: LotRule | null }>({ data: null })
const lotRuleItems = reactive<LotRuleItem[]>([])
const lotRuleInvalid = ref(false)
const hasQbTest = computed(() => itemArray.some(item => item.label === '启泵测试'))
const showLotRule = computed(() => lotRuleItems.length > 0 || !!lotRule.data)
const lotRuleText = computed(() => {
  if (lotRule.data?.description)
    return lotRule.data.description
  if (lotRuleItems.length)
    return buildLotRuleDescription(lotRuleItems)
  return lotRule.data?.name || ''
})
const lotRuleExample = computed(() => {
  if (!lotRuleItems.length)
    return ''
  return buildLotRulePreviewText(lotRuleItems)
})

const schema = computed(() => zodAdapter(
  z.object({
    mb005: z.string().min(1, '请选择品号属性'),
    lotCode: z.string()
      .min(1, '请填写物料批')
      .refine(
        val => val === val.trim() && !/ {2,}/.test(val) && !/(?:\r?\n){2,}/.test(val),
        '物料批前后不能有空格或换行，中间不能有连续空格或连续换行',
      ),
    ...(needItemCode.value ? { itemCode: z.string().min(1, '请选择品号') } : {}),
    wgNums: z.any().refine(value => value !== '' && value !== null && value !== undefined, '请填写外观抽样'),
    gnNums: z.any().refine(value => value !== '' && value !== null && value !== undefined, '请填写功能抽样'),
    gzlType: z.string().min(1, '请填写净含量采集类型'),
    gzlCount: z.any().refine(value => value !== '' && value !== null && value !== undefined, '请填写净含量样品数量'),
    qbCount: hasQbTest.value
      ? z.any().refine(value => value !== '' && value !== null && value !== undefined, '请填写启泵测试样品量')
      : z.any().optional(),
    requirements: z.string().min(1, '请填写巡检要求'),
  }),
))

const resetLotRule = () => {
  lotRule.data = null
  lotRuleItems.length = 0
  lotRuleInvalid.value = false
}

const loadLotRule = async (customerId?: number, mb005?: string) => {
  resetLotRule()
  if (!customerId || !mb005)
    return

  try {
    const res: ApiResult<LotRule | null> = await http.get('/production/lotRule/getByParams', {
      customerId,
      mb005,
    }, { skipLoading: true })

    if (res.code !== 200 || !res.data)
      return

    lotRule.data = res.data
    lotRuleItems.length = 0
    lotRuleItems.push(...parseLotRuleItems(res.data.itemArray))
  }
  catch {
    resetLotRule()
  }
}

const resolveLotRuleParams = (mesLotDayLine?: MesLotDayLine) => {
  if (mesLotDayLine?.customerId && !form.customerId)
    form.customerId = mesLotDayLine.customerId

  return {
    customerId: form.customerId ?? mesLotDayLine?.customerId,
    mb005: form.mb005,
  }
}

const loadBomItems = async () => {
  itemCodeOptions.value = []
  if (!needItemCode.value || !productNo.value)
    return

  try {
    const list: E10Item[] = await http.get('/e10/bom/item/all', { code: productNo.value }, { skipLoading: true })
    itemCodeOptions.value = (list || [])
      .filter(item => item.itemCode)
      .map(item => ({
        label: item.itemName ? `${item.itemCode} ${item.itemName}` : item.itemCode!,
        value: item.itemCode!,
      }))
  }
  catch {
    itemCodeOptions.value = []
  }
}

const handleMb005Confirm = async () => {
  if (!needItemCode.value)
    form.itemCode = ''
  if (!form.customerId && form.lotNo) {
    try {
      const mesLotRes: ApiResult<MesLot> = await http.get(`/production/mesLotActual/getByLotNo/${form.lotNo}`, undefined, { skipLoading: true })
      if (mesLotRes.code === 200 && mesLotRes.data) {
        Object.assign(currentMesLot, mesLotRes.data)
        if (mesLotRes.data.customerId)
          form.customerId = mesLotRes.data.customerId
      }
    }
    catch {
      // ignore
    }
  }
  await loadLotRule(form.customerId, form.mb005)
  await loadBomItems()
}

const resolveProductNo = async (mesLotDayLine?: MesLotDayLine) => {
  if (mesLotDayLine?.productNo)
    productNo.value = mesLotDayLine.productNo

  if (!form.lotNo)
    return

  try {
    const mesLotRes: ApiResult<MesLot> = await http.get(`/production/mesLotActual/getByLotNo/${form.lotNo}`, undefined, { skipLoading: true })
    if (mesLotRes.code === 200 && mesLotRes.data) {
      Object.assign(currentMesLot, mesLotRes.data)
      if (!productNo.value && mesLotRes.data.productNo)
        productNo.value = mesLotRes.data.productNo
    }
  }
  catch {
    // ignore
  }
}

const applyStandardDefaults = (standard: CpStandard) => {
  if (!form.wgNums && standard.wgNums) {
    form.wgNums = standard.wgNums
    markUnsavedDefault('wgNums')
  }
  if (!form.gnNums && standard.gnNums) {
    form.gnNums = standard.gnNums
    markUnsavedDefault('gnNums')
  }
  if (itemArray.some(item => item.label === '启泵测试') && !form.qbCount && standard.gnNums) {
    form.qbCount = standard.gnNums
    markUnsavedDefault('qbCount')
  }
  if (!form.requirements) {
    form.requirements = standard.requirements
    markUnsavedDefault('requirements')
  }
}

const loadCpStandardAndApply = async (code: string) => {
  try {
    const standardRes: ApiResult<CpStandard> = await http.get(`/qc/cpStandard/${code}`)
    if (standardRes.code === 200 && standardRes.data)
      applyStandardDefaults(standardRes.data)
  }
  catch {
    // ignore
  }
}

const handleItemCodeConfirm = () => {
  if (form.itemCode)
    loadCpStandardAndApply(form.itemCode)
}

const init = async (id: number, mesLotDayLine?: MesLotDayLine) => {
  if (!id)
    return
  loading.loading('加载中...')
  try {
    const res: ApiResult<E10Lot> = await http.get(`/qc/e10Lot/${id}`)
    if (res.code === 200 && res.data) {
      resetUnsavedFields()
      Object.assign(form, res.data)
      itemArray.length = 0
      if (form.itemArray) {
        itemArray.push(...JSON.parse(form.itemArray))
      }

      const { customerId, mb005 } = resolveLotRuleParams(mesLotDayLine)
      await loadLotRule(customerId, mb005)
      await resolveProductNo(mesLotDayLine)
      await loadBomItems()

      if (mesLotDayLine?.productNo)
        await loadCpStandardAndApply(mesLotDayLine.productNo)
    }
  }
  finally {
    loading.close()
  }
}

const initItem = async (lotNo: string) => {
  if (lotNo)
    form.lotNo = lotNo

  form.mb005 = ''
  try {
    const mesLotRes: ApiResult<MesLot> = await http.get(`/production/mesLotActual/getByLotNo/${lotNo}`, undefined, { skipLoading: true })
    if (mesLotRes.code === 200 && mesLotRes.data) {
      Object.assign(currentMesLot, mesLotRes.data)
      form.customerId = mesLotRes.data.customerId
      if (mesLotRes.data.productNo)
        productNo.value = mesLotRes.data.productNo
    }
  }
  catch {
    // ignore
  }

  resetLotRule()
  itemCodeOptions.value = []
}

const clearLotRuleInvalid = () => {
  lotRuleInvalid.value = false
}

const navigateToLotRuleDetail = () => {
  if (!showLotRule.value)
    return

  const query: string[] = []
  if (lotRule.data?.id) {
    query.push(`id=${lotRule.data.id}`)
  }
  else {
    const customerId = form.customerId
    const mb005 = form.mb005
    if (!customerId || !mb005) {
      toast.error('缺少客户或类型信息，无法查看批次规则')
      return
    }
    query.push(`customerId=${customerId}`, `mb005=${mb005}`)
  }

  uni.navigateTo({
    url: `/pagesProd/lotRule/detail?${query.join('&')}`,
  })
}

const submit = async () => {
  const formRes = await formRef.value?.validate()
  if (!formRes.valid)
    return

  // if (lotRuleItems.length) {
  //   const lotRuleResult = validateLotCode(form.lotCode || '', lotRuleItems)
  //   if (!lotRuleResult.valid) {
  //     lotRuleInvalid.value = true
  //     toast.error(lotRuleResult.message || '物料批不符合批次规则')
  //     return
  //   }
  // }
  // lotRuleInvalid.value = false

  const lotNoError = validateLotNoFormat(form.lotNo)
  if (lotNoError) {
    toast.error(lotNoError)
    return
  }

  btnLoading.value = true
  try {
    const payload = {
      id: form.id,
      lotNo: form.lotNo,
      e10Code: buildE10CodeFromLotNo(form.lotNo),
      lotCode: form.lotCode,
      mb005: form.mb005,
      itemCode: needItemCode.value ? form.itemCode : undefined,
      wgNums: form.wgNums,
      gnNums: form.gnNums,
      requirements: form.requirements,
      opNo: form.opNo,
      gzlType: form.gzlType,
      gzlCount: form.gzlCount,
      qbCount: hasQbTest.value ? form.qbCount : undefined,
      remark: form.remark,
    }
    const res: ApiResult<any> = form.id
      ? await http.put('/qc/e10Lot', payload)
      : await http.post('/qc/e10Lot', payload)

    if (res.code === 200) {
      toast.success({
        msg: form.id ? '修改成功' : '新增成功',
        closed() {
          uni.navigateBack().then(() => {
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
  eventChannel?.on('initItem', initItem)
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel?.off('initItem', initItem)
  eventChannel = null
})
</script>

<template>
  <wd-select-picker
    v-model="form.gzlType"
    v-model:visible="showGzlTypePicker"
    type="radio"
    :columns="gzlTypeOptions"
  />
  <wd-select-picker
    v-model="form.mb005"
    v-model:visible="showMb005Picker"
    type="radio"
    :columns="mb005Options"
    @confirm="handleMb005Confirm"
  />
  <wd-select-picker
    v-if="needItemCode"
    v-model="form.itemCode"
    v-model:visible="showItemCodePicker"
    type="radio"
    :columns="itemCodeOptions"
    @confirm="handleItemCodeConfirm"
  />
  <wd-form ref="formRef" :model="form" :schema="schema" :title-width="110">
    <view v-if="hasUnsavedDefaults" class="unsaved-tip">
      橙色字段为系统默认值，尚未保存，请确认后提交
    </view>
    <wd-form-item title="生产批" prop="lotNo">
      {{ form.lotNo }}
    </wd-form-item>
    <wd-form-item
      title="品号属性"
      :value="getOptionsLabel(mb005Options, form.mb005)"
      is-link
      prop="mb005"
      @click="showMb005Picker = true"
    />
    <wd-form-item
      v-if="showLotRule"
      title="批次规则"
      is-link
      @click="navigateToLotRuleDetail"
    >
      <view class="lot-rule-tip" :class="{ 'is-invalid': lotRuleInvalid }">
        <view class="lot-rule-tip__text">
          {{ lotRuleText }}
        </view>
        <view v-if="lotRuleExample" class="lot-rule-tip__example">
          示例：{{ lotRuleExample }}
        </view>
      </view>
    </wd-form-item>
    <wd-form-item title="物料批" prop="lotCode">
      <wd-input v-model="form.lotCode" @input="clearLotRuleInvalid" />
    </wd-form-item>
    <wd-form-item
      v-if="needItemCode"
      title="品号"
      :value="getOptionsLabel(itemCodeOptions, form.itemCode)"
      is-link
      prop="itemCode"
      @click="showItemCodePicker = true"
    />
    <wd-form-item title="外观抽样" prop="wgNums">
      <wd-input
        v-model="form.wgNums"
        type="number"
        :custom-class="unsavedFields.wgNums ? 'unsaved-default' : ''"
        @input="clearUnsavedFlag('wgNums')"
      />
    </wd-form-item>
    <wd-form-item title="功能抽样" prop="gnNums">
      <wd-input
        v-model="form.gnNums"
        type="number"
        :custom-class="unsavedFields.gnNums ? 'unsaved-default' : ''"
        @input="clearUnsavedFlag('gnNums')"
      />
    </wd-form-item>
    <wd-form-item
      title="净含量采集类型"
      :value="getOptionsLabel(gzlTypeOptions, form.gzlType)"
      is-link
      prop="gzlType"
      @click="showGzlTypePicker = true"
    />
    <wd-form-item title="净含量样品数量" prop="gzlCount">
      <wd-input v-model="form.gzlCount" type="number" />
    </wd-form-item>
    <wd-form-item v-if="hasQbTest" title="启泵测试样品量" prop="qbCount">
      <wd-input
        v-model="form.qbCount"
        type="number"
        :custom-class="unsavedFields.qbCount ? 'unsaved-default' : ''"
        @input="clearUnsavedFlag('qbCount')"
      />
    </wd-form-item>
    <wd-form-item title="巡检要求" prop="requirements">
      <wd-textarea
        v-model="form.requirements"
        :custom-class="unsavedFields.requirements ? 'unsaved-default' : ''"
        @input="clearUnsavedFlag('requirements')"
      />
    </wd-form-item>
    <wd-form-item title="备注" prop="remark">
      <wd-textarea v-model="form.remark" />
    </wd-form-item>
  </wd-form>

  <view class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submit">
      提交
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.unsaved-tip {
  padding: 16rpx 24rpx;
  margin-bottom: 8rpx;
  font-size: 24rpx;
  line-height: 1.5;
  color: var(--wot-warning-main);
  background-color: var(--wot-warning-surface);
}

.lot-rule-tip {
  width: 100%;
  padding: 12rpx 16rpx;
  font-size: 24rpx;
  line-height: 1.5;
  color: var(--wot-color-content);
  background-color: var(--wot-color-bg);
  border: 1px solid var(--wot-border-light);
  border-radius: 8rpx;
  box-sizing: border-box;

  &.is-invalid {
    color: var(--wot-danger-main);
    background-color: var(--wot-danger-surface);
    border-color: var(--wot-danger-main);
  }
}

.lot-rule-tip__label {
  margin-bottom: 4rpx;
  font-weight: 600;
}

.lot-rule-tip__example {
  margin-top: 8rpx;
  font-size: 22rpx;
  opacity: 0.85;
}

:deep(.unsaved-default.wd-input),
:deep(.unsaved-default.wd-textarea) {
  background-color: var(--wot-warning-surface) !important;

  .wd-input__inner,
  .wd-textarea__inner {
    color: var(--wot-warning-main);
  }
}
</style>
