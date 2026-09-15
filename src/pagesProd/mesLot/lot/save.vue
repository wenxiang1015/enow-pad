<script setup lang="ts">
import type { FormSchema } from '@wot-ui/ui'
import type { ApiResult } from '@/types/common/apiResult'
import type { LotRule } from '@/types/production/lotRule'
import type { LotRuleItem } from '@/types/production/lotRuleItem'
import type { MesLot } from '@/types/production/mesLot'
import type { E10Lot } from '@/types/qc/e10Lot'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { zodAdapter } from '@wot-ui/ui'
import { z } from 'zod'
import LotRuleTip from '@/components/LotRuleTip.vue'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  buildLotRuleDescription,
  parseLotRuleItems,
  validateLotCode,
} from '@/utils/production/lotRuleValidate'
import {
  MB005_OPTIONS,
  validateLotNoFormat,
} from '@/utils/qc/e10LotFormat'
import http from '@/utils/request'

definePage({
  name: 'mesLotProdLotSave',
  style: {
    navigationBarTitleText: '物料批登记',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)
const formRef = ref()
const showMb005Picker = ref(false)
const mb005Options = MB005_OPTIONS
const form = reactive<E10Lot>({
  id: undefined,
  lotNo: '',
  lotCode: '',
  wgNums: undefined,
  gnNums: undefined,
  requirements: '',
  gzlCount: 10,
  gzlType: '0',
  remark: '',
  customerId: undefined,
  mb005: '',
  e10Code: '',
})

const lotRule = reactive<{ data: LotRule | null }>({ data: null })
const lotRuleItems = reactive<LotRuleItem[]>([])
const lotRuleInvalid = ref(false)

const showLotRule = computed(() => lotRuleItems.length > 0 || !!lotRule.data)
const lotRuleText = computed(() => {
  if (lotRule.data?.description)
    return lotRule.data.description
  if (lotRuleItems.length)
    return buildLotRuleDescription(lotRuleItems)
  return lotRule.data?.name || ''
})

const isFilled = (value: unknown) => value !== '' && value !== null && value !== undefined

const schema: FormSchema = zodAdapter(
  z.object({
    mb005: z.string().min(1, '请选择品类'),
    lotCode: z.string().min(1, '请填写物料批'),
    gzlCount: z.any().refine(isFilled, '请填写罐装量采集次数'),
  }) as Parameters<typeof zodAdapter>[0],
)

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

const resolveMesLotContext = async (lotNo?: string) => {
  const targetLotNo = lotNo || form.lotNo
  if (!targetLotNo)
    return

  try {
    const mesLotRes: ApiResult<MesLot> = await http.get(
      `/production/mesLot/getByLotNo/${targetLotNo}`,
      undefined,
      { skipLoading: true },
    )
    if (mesLotRes.code === 200 && mesLotRes.data) {
      if (!form.customerId)
        form.customerId = mesLotRes.data.customerId
    }
  }
  catch {
    // ignore
  }
}

const handleMb005Confirm = async () => {
  if (!form.customerId)
    await resolveMesLotContext(form.lotNo)
  await loadLotRule(form.customerId, form.mb005)
}

const init = async (id: number) => {
  if (!id)
    return
  loading.loading('加载中...')
  try {
    const res: ApiResult<E10Lot> = await http.get(`/qc/e10Lot/${id}`)
    if (res.code === 200 && res.data) {
      Object.assign(form, {
        id: res.data.id,
        lotNo: res.data.lotNo || '',
        lotCode: res.data.lotCode || '',
        wgNums: res.data.wgNums,
        gnNums: res.data.gnNums,
        requirements: res.data.requirements || '',
        gzlCount: res.data.gzlCount ?? 10,
        gzlType: res.data.gzlType || '0',
        remark: res.data.remark || '',
        customerId: res.data.customerId,
        mb005: res.data.mb005 || '',
        e10Code: res.data.e10Code || '',
      })
      if (!form.customerId)
        await resolveMesLotContext(form.lotNo)
      await loadLotRule(form.customerId, form.mb005)
    }
  }
  finally {
    loading.close()
  }
}

const initItem = async (lotNo: string) => {
  form.lotNo = lotNo || ''
  form.mb005 = ''
  await resolveMesLotContext(form.lotNo)
  resetLotRule()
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
  if (!formRes?.valid)
    return

  const lotNoError = validateLotNoFormat(form.lotNo)
  if (lotNoError) {
    toast.error(lotNoError)
    return
  }

  if (lotRuleItems.length) {
    const lotRuleResult = validateLotCode(form.lotCode || '', lotRuleItems)
    if (!lotRuleResult.valid) {
      lotRuleInvalid.value = true
      toast.error(lotRuleResult.message || '物料批不符合批次规则')
      return
    }
  }
  lotRuleInvalid.value = false

  btnLoading.value = true
  try {
    const res: ApiResult<any> = form.id
      ? await http.put('/qc/e10Lot', form)
      : await http.post('/qc/e10Lot', form)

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
    v-model="form.mb005"
    v-model:visible="showMb005Picker"
    type="radio"
    :columns="mb005Options"
    @confirm="handleMb005Confirm"
  />
  <wd-form ref="formRef" :model="form" :schema="schema" :title-width="110">
    <wd-form-item title="生产批" prop="lotNo">
      {{ form.lotNo }}
    </wd-form-item>
    <wd-form-item
      title="品类"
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
      <LotRuleTip
        :description="lotRuleText"
        :items="lotRuleItems"
        :imgs="lotRule.data?.imgs"
        :invalid="lotRuleInvalid"
        @click="navigateToLotRuleDetail"
      />
    </wd-form-item>
    <wd-form-item title="物料批" prop="lotCode">
      <wd-textarea
        v-model="form.lotCode"
        placeholder="请输入物料批"
        auto-height
        @input="clearLotRuleInvalid"
      />
    </wd-form-item>
    <wd-form-item title="罐装量采集次数" prop="gzlCount">
      <wd-input v-model="form.gzlCount" type="digit" />
    </wd-form-item>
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
