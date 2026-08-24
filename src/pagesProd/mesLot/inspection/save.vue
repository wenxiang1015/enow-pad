<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { ProductionInspection } from '@/types/production/productionInspection'
import type { ProductionProcessVerification } from '@/types/production/processVerification'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useAuthStore } from '@/store/authStore'
import http from '@/utils/request'
import { resolvePageQueryId, resolvePageQueryParam } from '@/utils/pageContext'

definePage({
  name: 'mesLotProductionInspectionSave',
  style: {
    navigationBarTitleText: '巡检登记',
  },
})

const toast = useGlobalToast()
const authStore = useAuthStore()
const btnLoading = ref(false)
const isViewMode = ref(false)

const form = reactive<ProductionInspection>({
  id: undefined,
  verificationId: undefined,
  equipmentNo: '',
  lotNo: '',
  itemCode: '',
  itemName: '',
  batchNumber: '',
  createBy: '',
  remark: '',
})

const applyVerificationContext = (item: ProductionProcessVerification) => {
  const nickName = String(authStore.user?.nickName ?? '').trim()
  Object.assign(form, {
    id: undefined,
    verificationId: item.id,
    equipmentNo: item.equipmentNo || '',
    lotNo: item.lotNo || '',
    itemCode: item.itemCode || '',
    itemName: item.itemName || '',
    batchNumber: item.batchNumber || '',
    createBy: nickName,
    remark: '',
  })
  isViewMode.value = false
}

const initById = async (id: number) => {
  const res = await http.get<ApiResult<ProductionInspection>>(`/sc/productionInspection/${id}`)
  if (res.code !== 200 || !res.data) {
    toast.error('加载巡检记录失败')
    return
  }
  Object.assign(form, res.data)
  isViewMode.value = false
}

const initItem = async (item: ProductionProcessVerification) => {
  if (!item.id) {
    toast.error('缺少生产过程确认记录')
    return
  }
  if (!item.equipmentNo || !item.lotNo || !item.batchNumber) {
    toast.error('记录信息不完整')
    return
  }
  applyVerificationContext(item)
}

const loadVerificationById = async (verificationId: number) => {
  try {
    const res = await http.get<ApiResult<ProductionProcessVerification>>(`/production/verification/${verificationId}`)
    if (res.code === 200 && res.data)
      await initItem(res.data)
    else
      toast.error(res.msg || '加载生产过程信息失败')
  }
  catch (err) {
    console.error('[productionInspection] load verification failed', err)
    toast.error('加载生产过程信息失败')
  }
}

const submit = async () => {
  const remark = String(form.remark ?? '').trim()
  if (!remark) {
    toast.error('请填写巡检备注')
    return
  }
  const nickName = String(authStore.user?.nickName ?? '').trim()
  if (!nickName) {
    toast.error('用户信息异常，请重新登录')
    return
  }
  if (!form.verificationId) {
    toast.error('缺少确认记录，无法提交巡检')
    return
  }

  btnLoading.value = true
  try {
    if (form.id) {
      const res = await http.put<ApiResult<unknown>>('/sc/productionInspection/update', {
        id: form.id,
        verificationId: form.verificationId,
        remark,
      })
      if (res.code === 200) {
        toast.success('保存成功')
        uni.$emit('refreshProductionInspection')
        uni.navigateBack()
      }
      else {
        toast.error(res.msg || '保存失败')
      }
      return
    }

    const payload: ProductionInspection = {
      verificationId: form.verificationId,
      remark,
    }
    const res = await http.post<ApiResult<unknown>>('/sc/productionInspection/insert', payload)
    if (res.code === 200) {
      toast.success('保存成功')
      uni.$emit('refreshProductionInspection')
      uni.navigateBack()
    }
    else {
      toast.error(res.msg || '保存失败')
    }
  }
  catch (err) {
    console.error('[生产巡检] submit failed', err)
    toast.error('保存失败')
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
  eventChannel?.on('init', initById)
  eventChannel?.on('initItem', initItem)

  const recordId = resolvePageQueryId(options as Record<string, unknown>)
  if (recordId) {
    void initById(recordId)
    return
  }

  const verificationId = resolvePageQueryParam(options as Record<string, unknown>, 'verificationId')
  if (verificationId)
    void loadVerificationById(verificationId)
})

onUnload(() => {
  eventChannel?.off('init', initById)
  eventChannel?.off('initItem', initItem)
  eventChannel = null
})
</script>

<template>
<view class="form-wrap">
    <wd-form :model="form" :title-width="110">
      <wd-form-item title="生产线">
        {{ form.equipmentNo || '-' }}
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
      <wd-form-item title="巡检人">
        {{ form.createBy || '-' }}
      </wd-form-item>
      <wd-form-item title="备注" prop="remark">
        <wd-textarea
          v-model="form.remark"
          placeholder="请输入巡检备注"
          :maxlength="500"
          auto-height
          :disabled="isViewMode"
        />
      </wd-form-item>
    </wd-form>

    <view v-if="!isViewMode" class="footer-actions">
      <wd-button block :loading="btnLoading" :disabled="btnLoading" @click="submit">
        {{ form.id ? '保存' : '提交' }}
      </wd-button>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.form-wrap {
  padding-bottom: 160rpx;
}

.footer-actions {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 0 30rpx 30rpx;
  background: var(--wot-bg-card, #fff);
  z-index: 999;
}
</style>
