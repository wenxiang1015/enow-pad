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
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  buildLotRuleDescription,
  buildLotRulePreviewText,
  parseLotRuleItems,
  validateLotCode,
} from '@/utils/production/lotRuleValidate'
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
const lotRuleExample = computed(() => {
  if (!lotRuleItems.length)
    return ''
  return buildLotRulePreviewText(lotRuleItems)
})

const isFilled = (value: unknown) => value !== '' && value !== null && value !== undefined

const schema: FormSchema = zodAdapter(
  z.object({
    lotCode: z.string().min(1, '请填写成品批'),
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
    console.log(res.data)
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
      form.customerId = mesLotRes.data.customerId
      form.mb005 = mesLotRes.data.mb005 || ''
    }
  }
  catch {
    // ignore
  }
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
      })
      if (!form.customerId || !form.mb005)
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
  await resolveMesLotContext(form.lotNo)
  await loadLotRule(form.customerId, form.mb005)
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
    const type = form.mb005
    if (!customerId || !type) {
      toast.error('缺少客户或类型信息，无法查看批次规则')
      return
    }
    query.push(`customerId=${customerId}`, `type=${type}`)
  }

  uni.navigateTo({
    url: `/pagesProd/lotRule/detail?${query.join('&')}`,
  })
}

const submit = async () => {
  const formRes = await formRef.value?.validate()
  if (!formRes?.valid)
    return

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
    const payload = { ...form }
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
  <wd-form ref="formRef" :model="form" :schema="schema" :title-width="110">
    <wd-form-item title="生产批" prop="lotNo">
      {{ form.lotNo }}
    </wd-form-item>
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

.lot-rule-tip__example {
  margin-top: 8rpx;
  font-size: 22rpx;
  opacity: 0.85;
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
