<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { ProductionProcessVerification } from '@/types/production/processVerification'
import type { ProductionInspection } from '@/types/production/productionInspection'
import type { InspectionStandardItem, ProductionInspectionItem } from '@/utils/mesLotInspectionArray'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useAuthStore } from '@/store/authStore'
import {
  buildProductionInspectionItems,
  formatBcpLotCodes,
  formatShiftText,
  parseInspectionArrayRaw,
  parseProductionInspectionItemArray,
} from '@/utils/mesLotInspectionArray'
import { resolvePageQueryId, resolvePageQueryParam } from '@/utils/pageContext'
import http from '@/utils/request'
import { formatDateParam } from '@/utils/tools'

definePage({
  name: 'mesLotProductionInspectionSave',
  style: {
    navigationBarTitleText: '巡检登记',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const authStore = useAuthStore()
const btnLoading = ref(false)

const formatLimit = (limit?: string, unit?: string) => {
  const v = String(limit ?? '').trim()
  if (!v)
    return '-'
  const u = String(unit ?? '').trim()
  return u ? `${v}${u}` : v
}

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

const dayLine = reactive<Partial<MesLotDayLine>>({})
const itemArray = ref<ProductionInspectionItem[]>([])
const standardItems = ref<InspectionStandardItem[]>([])

const headerDisplay = computed(() => ({
  lotNo: form.lotNo || '-',
  lineNo: dayLine.lineNo || form.equipmentNo || '-',
  batchNumber: form.batchNumber || dayLine.lotCode || '-',
  workDate: formatDateParam(dayLine.workDate) || '-',
  shift: formatShiftText(dayLine.sailings),
  customerName: dayLine.customerName || '-',
  itemCode: form.itemCode || '-',
  itemName: form.itemName || '-',
  bcpLotCodes: formatBcpLotCodes(dayLine.bcpArray) || '-',
}))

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
}

const loadDayLine = async (dayLineId?: number) => {
  if (!dayLineId)
    return
  const res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${dayLineId}`)
  if (res.code === 200 && res.data)
    Object.assign(dayLine, res.data)
}

const loadItemStandards = async (itemCode?: string) => {
  const code = String(itemCode ?? '').trim()
  if (!code) {
    standardItems.value = []
    itemArray.value = []
    return
  }
  const res = await http.get<ApiResult<{ itemArray?: string }>>(`/production/item/code/${encodeURIComponent(code)}`)
  if (res.code === 200 && res.data) {
    standardItems.value = parseInspectionArrayRaw(res.data.itemArray)
    itemArray.value = buildProductionInspectionItems(standardItems.value)
  }
  else {
    standardItems.value = []
    itemArray.value = []
  }
}

const initItem = async (item: ProductionProcessVerification) => {
  if (!item.id) {
    toast.error('缺少生产过程确认记录')
    return
  }
  applyVerificationContext(item)
  loading.loading('加载中...')
  try {
    await Promise.all([
      loadDayLine(item.mesLotDayLineId),
      loadItemStandards(item.itemCode),
    ])
    if (!standardItems.value.length) {
      toast.error('请先维护产品检验项目')
      setTimeout(() => uni.navigateBack(), 800)
    }
  }
  finally {
    loading.close()
  }
}

const initById = async (id: number) => {
  loading.loading('加载中...')
  try {
    const res = await http.get<ApiResult<ProductionInspection>>(`/sc/productionInspection/${id}`)
    if (res.code !== 200 || !res.data) {
      toast.error('加载巡检记录失败')
      return
    }
    Object.assign(form, res.data)
    const verificationRes = await http.get<ApiResult<ProductionProcessVerification>>(`/production/verification/${res.data.verificationId}`)
    if (verificationRes.code === 200 && verificationRes.data)
      await loadDayLine(verificationRes.data.mesLotDayLineId)
    await loadItemStandards(form.itemCode)
    const saved = parseProductionInspectionItemArray(res.data.itemArray)
    itemArray.value = buildProductionInspectionItems(standardItems.value, saved)
  }
  finally {
    loading.close()
  }
}

const loadVerificationById = async (verificationId: number) => {
  const res = await http.get<ApiResult<ProductionProcessVerification>>(`/production/verification/${verificationId}`)
  if (res.code === 200 && res.data)
    await initItem(res.data)
  else
    toast.error(res.msg || '加载生产过程信息失败')
}

const submit = async () => {
  const nickName = String(authStore.user?.nickName ?? '').trim()
  if (!nickName) {
    toast.error('用户信息异常，请重新登录')
    return
  }
  if (!form.verificationId) {
    toast.error('缺少确认记录，无法提交巡检')
    return
  }
  if (!standardItems.value.length) {
    toast.error('请先维护产品检验项目')
    return
  }

  // for (const item of itemArray.value) {
  //   if (!String(item.value ?? '').trim()) {
  //     toast.error(`请填写「${item.label}」巡检值`)
  //     return
  //   }
  // }

  btnLoading.value = true
  try {
    const payload: ProductionInspection = {
      verificationId: form.verificationId,
      itemArray: JSON.stringify(itemArray.value.map(item => ({
        label: item.label,
        upperLimit: String(item.upperLimit ?? '').trim(),
        lowerLimit: String(item.lowerLimit ?? '').trim(),
        value: String(item.value ?? '').trim(),
        unit: String(item.unit ?? '').trim(),
      }))),
      remark: String(form.remark ?? '').trim(),
    }
    const res: ApiResult<unknown> = form.id
      ? await http.put('/sc/productionInspection/update', { ...payload, id: form.id })
      : await http.post('/sc/productionInspection/insert', payload)

    if (res.code === 200) {
      toast.success({
        msg: form.id ? '保存成功' : '提交成功',
        closed() {
          uni.$emit('refreshProductionInspection')
          uni.navigateBack()
        },
      })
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
    <view class="section-title">
      基本信息
    </view>
    <wd-form :model="form" :title-width="120">
      <wd-form-item title="生产批">
        {{ headerDisplay.lotNo }}
      </wd-form-item>
      <wd-form-item title="线号">
        {{ headerDisplay.lineNo }}
      </wd-form-item>
      <wd-form-item title="产品批号">
        {{ headerDisplay.batchNumber }}
      </wd-form-item>
      <wd-form-item title="生产日期">
        {{ headerDisplay.workDate }}
      </wd-form-item>
      <wd-form-item title="班次">
        {{ headerDisplay.shift }}
      </wd-form-item>
      <wd-form-item title="客户名称">
        {{ headerDisplay.customerName }}
      </wd-form-item>
      <wd-form-item title="产品代码">
        {{ headerDisplay.itemCode }}
      </wd-form-item>
      <wd-form-item title="产品名称">
        {{ headerDisplay.itemName }}
      </wd-form-item>
      <wd-form-item title="半成品批号">
        {{ headerDisplay.bcpLotCodes }}
      </wd-form-item>
      <wd-form-item title="巡检人">
        {{ form.createBy || '-' }}
      </wd-form-item>
    </wd-form>

    <view class="section-title">
      巡检项目
    </view>
    <wd-table :data="itemArray">
      <wd-table-column prop="label" label="检查项目" align="center" :width="180" />
      <wd-table-column prop="upperLimit" label="上限" align="center" :width="120">
        <template #value="{ row }">
          {{ formatLimit(row.upperLimit, row.unit) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="lowerLimit" label="下限" align="center" :width="120">
        <template #value="{ row }">
          {{ formatLimit(row.lowerLimit, row.unit) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="value" label="巡检值" align="center" :width="200">
        <template #value="{ row }">
          <view class="value-cell">
            <wd-input v-model="row.value" type="number" />
            <text class="unit-readonly">
              {{ row.unit }}
            </text>
          </view>
        </template>
      </wd-table-column>
    </wd-table>

    <wd-form :model="form" :title-width="120">
      <wd-form-item title="备注" prop="remark">
        <wd-textarea v-model="form.remark" placeholder="请输入备注" :maxlength="500" auto-height />
      </wd-form-item>
    </wd-form>

    <view class="footer-actions">
      <wd-button block :loading="btnLoading" :disabled="btnLoading" @click="submit">
        {{ form.id ? '保存' : '提交' }}
      </wd-button>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.form-wrap {
  padding: 20rpx 24rpx 180rpx;
}

.section-title {
  margin: 20rpx 0 16rpx;
  padding-left: 12rpx;
  border-left: 8rpx solid var(--wot-theme-color, #007aff);
  font-size: 28rpx;
  font-weight: 600;
  color: var(--wot-text-primary, #333);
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

.value-cell {
  display: flex;
  align-items: center;
  gap: 8rpx;
}

.unit-readonly {
  min-width: 56rpx;
  font-size: 24rpx;
  color: var(--wot-text-secondary, #888);
  flex-shrink: 0;
}
</style>
