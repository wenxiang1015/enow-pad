<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { E10Lot } from '@/types/qc/e10Lot'
import { zodAdapter, type FormSchema } from '@wot-ui/ui'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { z } from 'zod'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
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
})

const isFilled = (value: unknown) => value !== '' && value !== null && value !== undefined

const schema: FormSchema = zodAdapter(
  z.object({
    lotCode: z.string().min(1, '请填写成品批'),
    gzlCount: z.any().refine(isFilled, '请填写罐装量采集次数'),
  }) as Parameters<typeof zodAdapter>[0],
)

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
      })
    }
  }
  finally {
    loading.close()
  }
}

const initItem = (lotNo: string) => {
  form.lotNo = lotNo || ''
}

const submit = async () => {
  const formRes = await formRef.value?.validate()
  if (!formRes?.valid)
    return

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
    <wd-form-item title="物料批" prop="lotCode">
      <wd-input v-model="form.lotCode" />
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