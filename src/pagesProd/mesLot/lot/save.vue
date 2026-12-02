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
import { extractOcrWords, textRecognition } from '@/api/common'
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
const ocrLoading = ref(false)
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
/** 生产批品号，用于批号规则优先级匹配 */
const contextProductNo = ref('')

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

const loadLotRule = async (customerId?: number, mb005?: string, itemCode?: string) => {
  resetLotRule()
  // 必须按客户匹配；客户未维护规则时不加载、提交时不校验
  if (!customerId || !mb005)
    return

  try {
    const params: Record<string, string | number> = { customerId, mb005 }
    const code = String(itemCode || '').trim()
    if (code)
      params.itemCode = code

    const res: ApiResult<LotRule | null> = await http.get(
      '/production/lotRule/getByParams',
      params,
      { skipLoading: true },
    )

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
      `/production/mesLotActual/getByLotNo/${targetLotNo}`,
      undefined,
      { skipLoading: true },
    )
    if (mesLotRes.code === 200 && mesLotRes.data) {
      if (!form.customerId)
        form.customerId = mesLotRes.data.customerId
      const productNo = String(mesLotRes.data.productNo || '').trim()
      if (productNo)
        contextProductNo.value = productNo
    }
  }
  catch {
    // ignore
  }
}

const handleMb005Confirm = async () => {
  if (!form.customerId || !contextProductNo.value)
    await resolveMesLotContext(form.lotNo)
  await loadLotRule(form.customerId, form.mb005, contextProductNo.value)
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
      if (!form.customerId || !contextProductNo.value)
        await resolveMesLotContext(form.lotNo)
      await loadLotRule(form.customerId, form.mb005, contextProductNo.value)
    }
  }
  finally {
    loading.close()
  }
}

const initItem = async (lotNo: string) => {
  form.lotNo = lotNo || ''
  form.mb005 = ''
  contextProductNo.value = ''
  await resolveMesLotContext(form.lotNo)
  resetLotRule()
}

const clearLotRuleInvalid = () => {
  lotRuleInvalid.value = false
}

/** 从 OCR 文本行中挑出最可能的物料批 */
const pickLotCodeFromOcr = (words: string[]) => {
  const lines = words.map(w => w.trim()).filter(Boolean)
  if (!lines.length)
    return ''

  const candidates: string[] = []
  const pushUnique = (text: string) => {
    const value = text.trim()
    if (!value || candidates.includes(value))
      return
    candidates.push(value)
  }

  lines.forEach(pushUnique)
  pushUnique(lines.join('\n'))
  pushUnique(lines.join(''))
  pushUnique(lines.join(' '))

  if (lotRuleItems.length) {
    const matched = candidates.find(text => validateLotCode(text, lotRuleItems).valid)
    if (matched)
      return matched
  }

  // 无规则匹配时：多行优先保留换行（批次规则常含换行段），单行直接取原文
  return lines.length > 1 ? lines.join('\n') : lines[0]
}

const applyOcrLotCode = async (filePath: string) => {
  ocrLoading.value = true
  try {
    const res = await textRecognition(filePath)
    if (res?.error_code || res?.error_msg) {
      toast.error(res.error_msg || `识别失败(${res.error_code})`)
      return
    }
    const words = extractOcrWords(res)
    if (!words.length) {
      toast.error(res?.msg || '未识别到批号文字，请重新拍摄')
      return
    }
    const lotCode = pickLotCodeFromOcr(words)
    if (!lotCode) {
      toast.error('未识别到批号文字，请重新拍摄')
      return
    }
    form.lotCode = lotCode
    clearLotRuleInvalid()
    if (lotRuleItems.length) {
      const check = validateLotCode(lotCode, lotRuleItems)
      if (!check.valid) {
        lotRuleInvalid.value = true
        toast.show(check.message || '已填入识别结果，请核对是否符合批次规则')
        return
      }
    }
    toast.success('批号识别成功')
  }
  catch (e: any) {
    toast.error(e?.message || e?.msg || '识别失败')
  }
  finally {
    ocrLoading.value = false
  }
}

const scanLotCodeByOcr = () => {
  if (ocrLoading.value || btnLoading.value)
    return
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['camera', 'album'],
    success: (res) => {
      const path = res.tempFilePaths?.[0]
      if (path)
        applyOcrLotCode(path)
    },
    fail: (err) => {
      if (String(err?.errMsg || '').includes('cancel'))
        return
      toast.error('打开相机失败，请检查摄像头权限')
    },
  })
}

const navigateToLotRuleDetail = () => {
  if (!showLotRule.value)
    return

  const query: string[] = []
  if (lotRule.data?.id) {
    query.push(`id=${lotRule.data.id}`)
  }
  else {
    const mb005 = form.mb005
    if (!mb005) {
      toast.error('缺少类型信息，无法查看批次规则')
      return
    }
    query.push(`mb005=${mb005}`)
    if (form.customerId)
      query.push(`customerId=${form.customerId}`)
    if (contextProductNo.value)
      query.push(`itemCode=${encodeURIComponent(contextProductNo.value)}`)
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
      <view class="lot-code-field">
        <wd-textarea
          v-model="form.lotCode"
          placeholder="请输入物料批，或拍照识别"
          auto-height
          @input="clearLotRuleInvalid"
        />
        <view
          class="lot-code-field__scan"
          :class="{ 'is-busy': ocrLoading }"
          @click.stop="scanLotCodeByOcr"
        >
          <wd-loading v-if="ocrLoading" size="18px" />
          <wd-icon
            v-else
            name="camera"
            size="20px"
            color="var(--wot-theme-color)"
          />
        </view>
      </view>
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

.lot-code-field {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  width: 100%;
}

.lot-code-field :deep(.wd-textarea) {
  flex: 1;
  min-width: 0;
}

.lot-code-field__scan {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56rpx;
  height: 56rpx;
  margin-top: 4rpx;
}

.lot-code-field__scan.is-busy {
  opacity: 0.7;
  pointer-events: none;
}
</style>
