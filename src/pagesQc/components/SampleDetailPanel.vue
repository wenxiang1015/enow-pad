<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { QcMaterialRecord } from '@/types/qc/materialRecord'
import type { QcSampleForm } from '@/types/qc/sampleForm'
import { computed, reactive, ref } from 'vue'
import http from '@/utils/request'
import { resetForm } from '@/utils/tools'

const props = defineProps<{
  record: QcMaterialRecord
}>()

const form = reactive<QcSampleForm>({})
const reasonOptions = ref<string[]>([])
const handleWayOptions = ref<string[]>([])
const showConclusionPicker = ref(false)
const showReasonPicker = ref(false)
const showHandleWayPicker = ref(false)

const sampleConclusionOptions: Options[] = [
  { label: '合格', value: '合格' },
  { label: '不合格', value: '不合格' },
  { label: '未检测', value: '未检测' },
]
const reasonPickerColumns = computed(() => reasonOptions.value.map(item => ({ label: item, value: item })))
const handleWayPickerColumns = computed(() => handleWayOptions.value.map(item => ({ label: item, value: item })))

const parseConfigList = (value: unknown) => {
  if (value == null)
    return []
  if (Array.isArray(value))
    return value.map(v => String(v).trim()).filter(Boolean)
  return String(value).split(/[,\n]/).map(v => v.trim()).filter(Boolean)
}

const loadConfigOptions = async () => {
  try {
    const [reasonRes, handleWayRes] = await Promise.all([
      http.get('/system/config/configKey/un_qualified_reason') as Promise<ApiResult<string>>,
      http.get('/system/config/configKey/handle_way') as Promise<ApiResult<string>>,
    ])
    reasonOptions.value = parseConfigList(reasonRes?.data ?? reasonRes?.msg)
    handleWayOptions.value = parseConfigList(handleWayRes?.data ?? handleWayRes?.msg)
  }
  catch {
    // 配置加载失败时保持空列表
  }
}

const sampleItemUnit = () => {
  return ['101', '102', '104'].includes(form.mb005 || '') ? 'pcs' : 'g'
}

const reset = () => {
  resetForm(form)
}

const init = async (sampleId: number) => {
  await loadConfigOptions()
  const res = await http.get(`/qc/sample/${sampleId}`) as ApiResult<QcSampleForm>
  if (res.code === 200 && res.data) {
    const data = res.data
    Object.assign(form, data, {
      errorType: data.errorType || '',
      handleTime: data.handleTime || '',
      errorDescription: data.errorDescription || '',
      handlingComments: data.handlingComments || '',
      conclusion: data.conclusion ?? '',
      unQualifiedReason: data.unQualifiedReason || '',
      unQualifiedPhenomenon: Array.isArray(data.unQualifiedPhenomenon)
        ? data.unQualifiedPhenomenon
        : (data.unQualifiedPhenomenon
            ? String(data.unQualifiedPhenomenon).split(/[,\n]/).map(v => v.trim()).filter(Boolean)
            : []),
    })
  }
}

const getSubmitData = () => {
  const phenomena = Array.isArray(form.unQualifiedPhenomenon)
    ? form.unQualifiedPhenomenon.join(',')
    : (form.unQualifiedPhenomenon || '')
  let handleTime = form.handleTime
  if (handleTime && typeof handleTime === 'string' && handleTime.includes(' '))
    handleTime = handleTime.replace(' ', 'T')
  return {
    id: props.record.sampleId,
    conclusion: form.conclusion,
    errorType: form.errorType,
    handleTime,
    errorDescription: form.errorDescription,
    handlingComments: form.handlingComments,
    unQualifiedReason: form.unQualifiedReason,
    unQualifiedPhenomenon: phenomena,
  }
}

defineExpose({
  reset,
  init,
  getSubmitData,
})
</script>

<template>
  <view v-if="record.sampleId" class="sample-detail">
    <view class="qc-info-row">
      <text class="qc-info-row__label">品名</text>
      <text class="qc-info-row__value">{{ form.itemName || record.itemName }}</text>
    </view>
    <view class="qc-info-row">
      <text class="qc-info-row__label">批号</text>
      <text class="qc-info-row__value">{{ form.lotCode || record.lotCode }}</text>
    </view>
    <view class="qc-info-row">
      <text class="qc-info-row__label">工厂</text>
      <text class="qc-info-row__value">
        <text v-if="(form.factory || record.factory) === '0'" class="qc-factory-yn">宜侬</text>
        <text v-else-if="(form.factory || record.factory) === '1'" class="qc-factory-yc">瀛彩</text>
        <text v-else>-</text>
      </text>
    </view>
    <view class="qc-info-row">
      <text class="qc-info-row__label">规格</text>
      <text class="qc-info-row__value">{{ form.spec || record.spec || '-' }}</text>
    </view>
    <view class="qc-info-row">
      <text class="qc-info-row__label">到货数量</text>
      <text class="qc-info-row__value">
        {{ form.arrivedNums || record.arrivedNums || '-' }}
        <text v-if="form.arrivedNums || record.arrivedNums">{{ sampleItemUnit() }}</text>
      </text>
    </view>
    <view class="qc-info-row">
      <text class="qc-info-row__label">单据编号</text>
      <text class="qc-info-row__value">{{ form.docNo || record.docNo || '-' }}</text>
    </view>
    <view class="qc-info-row">
      <text class="qc-info-row__label">取样编号</text>
      <text class="qc-info-row__value">{{ record.sampleId }}</text>
    </view>
    <view class="qc-info-row">
      <text class="qc-info-row__label">取样人</text>
      <text class="qc-info-row__value">{{ form.createBy || '-' }}</text>
    </view>
    <view class="qc-info-row">
      <text class="qc-info-row__label">取样时间</text>
      <text class="qc-info-row__value">{{ form.createTime || '-' }}</text>
    </view>

    <view class="qc-section-title">
      处理信息
    </view>
    <wd-form :model="form" :title-width="100">
      <wd-form-item
        title="结论"
        :value="form.conclusion || '请选择'"
        is-link
        @click="showConclusionPicker = true"
      />
      <wd-form-item
        title="不合格原因"
        :value="form.unQualifiedReason || '请选择'"
        is-link
        @click="showReasonPicker = true"
      />
      <wd-form-item
        title="处理方式"
        :value="form.errorType || '请选择'"
        is-link
        @click="showHandleWayPicker = true"
      />
      <wd-form-item title="处理完成时间">
        <wd-datetime-picker v-model="form.handleTime" type="datetime" />
      </wd-form-item>
      <wd-form-item title="异常描述">
        <wd-textarea v-model="form.errorDescription" auto-height />
      </wd-form-item>
      <wd-form-item title="处理备注">
        <wd-textarea v-model="form.handlingComments" auto-height />
      </wd-form-item>
    </wd-form>

    <wd-select-picker
      v-model="form.conclusion"
      v-model:visible="showConclusionPicker"
      type="radio"
      :columns="sampleConclusionOptions"
    />
    <wd-select-picker
      v-model="form.unQualifiedReason"
      v-model:visible="showReasonPicker"
      type="radio"
      :columns="reasonPickerColumns"
    />
    <wd-select-picker
      v-model="form.errorType"
      v-model:visible="showHandleWayPicker"
      type="radio"
      :columns="handleWayPickerColumns"
    />
  </view>
</template>

<style scoped lang="scss">
@use './styles/qc-common.scss' as *;

.sample-detail {
  margin-bottom: 4px;
}
</style>
