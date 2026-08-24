<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { MesLot } from '@/types/production/mesLot'
import type { ProductionTemplate } from '@/types/production/productionTemplate'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useAuthStore } from '@/store/authStore'
import http from '@/utils/request'
import { getOptionsLabel } from '@/utils/tools'

definePage({
  name: 'mesLotDf',
  style: {
    navigationBarTitleText: '清洁消毒',
  },
})

class DfItemEntity {
  type?: number = 0
  options?: Options[] = []
  label?: string
  value?: string | number | (string | number)[] | null
  standard?: string
  condition?: string
  subLabel?: string
  remark?: string
}

const toast = useGlobalToast()
const authStore = useAuthStore()
const btnLoading = ref(false)
const showTypePicker = ref(false)
const showValuePicker = ref(false)
const radioFlag = ref(true)
const currentRow = ref<DfItemEntity>(new DfItemEntity())
const currentKey = ref<'value' | 'remark'>('value')
const currentOptions = reactive<Options[]>([])

const form = reactive<any>({
  type: '',
  opUser: '',
  opTime: '',
})
const mesLot = reactive<MesLot>({})
const cleanArray = reactive<DfItemEntity[]>([])
const disinfectionArray = reactive<DfItemEntity[]>([])
const inspectionArray = reactive<DfItemEntity[]>([])

const hgOptions: Options[] = [
  { label: '合格', value: '合格' },
  { label: '不合格', value: '不合格' },
]

const typeOptions: Options[] = [
  { label: '批次间清洁(同产品)', value: '批次间清洁(同产品)' },
  { label: '换品种清洁', value: '换品种清洁' },
  { label: '定期深度清洁', value: '定期深度清洁' },
  { label: '异常后清洁', value: '异常后清洁' },
]

const formatTextValue = (val: unknown) => {
  if (Array.isArray(val))
    return val.join('、')
  return val ?? ''
}

const normalizeRow = (item: any): DfItemEntity => {
  const row = Object.assign(new DfItemEntity(), item)
  row.type = Number(row.type ?? 0)
  if (row.type === 0 && Array.isArray(row.value))
    row.value = formatTextValue(row.value) as string
  row.remark = String(formatTextValue(row.remark))
  return row
}

const copyToRemark = (array: DfItemEntity[]) => {
  for (const item of array)
    item.remark = String(formatTextValue(item.value))
}

const normalizeOptions = (options: any[] = []): Options[] => {
  return options.map((item: any) => ({
    label: item.label ?? item.text ?? String(item.value ?? ''),
    value: item.value ?? item.label ?? item.text,
  }))
}

const getPickerDisplay = (value: unknown, options: Options[], multiple = false) => {
  if (multiple) {
    const values = Array.isArray(value) ? value : []
    if (!values.length)
      return '请选择'
    return values
      .map(v => options.find(item => item.value === v)?.label ?? v)
      .join('、')
  }
  if (value === null || value === undefined || value === '')
    return '请选择'
  return options.find(item => item.value === value)?.label ?? String(value)
}

const openPicker = (
  row: DfItemEntity,
  options: Options[],
  multiple = false,
  field: 'value' | 'remark' = 'value',
) => {
  currentRow.value = row
  currentKey.value = field
  currentOptions.length = 0
  currentOptions.push(...options)
  radioFlag.value = !multiple
  showValuePicker.value = true
}

const getTemplateArray = async (type: string) => {
  const templateRes: ApiResult<ProductionTemplate> = await http.get(`/production/template/${type}`)
  if (templateRes.code === 200 && templateRes.data) {
    const tempArray = JSON.parse(templateRes.data.itemArray)
    if (type === 'clean') {
      cleanArray.length = 0
      cleanArray.push(...tempArray.map((item: any) => normalizeRow(item)))
    }
    else if (type === 'disinfection') {
      disinfectionArray.length = 0
      disinfectionArray.push(...tempArray.map((item: any) => normalizeRow(item)))
    }
    else if (type === 'inspection') {
      inspectionArray.length = 0
      inspectionArray.push(...tempArray.map((item: any) => normalizeRow(item)))
    }
  }
}

const init = async (obj: { id?: string | number }) => {
  if (!obj?.id)
    return
  btnLoading.value = true
  try {
    const res: ApiResult<MesLot> = await http.get(`/production/mesLot/${obj.id}`)
    if (res.code === 200 && res.data) {
      Object.assign(mesLot, res.data)
      const currentJson = res.data.cleanJson
      if (currentJson) {
        const json = JSON.parse(currentJson)
        form.opUser = json.opUser || ''
        form.opTime = json.opTime || ''
        form.type = json.type || ''
        cleanArray.length = 0
        if (json.cleanArray)
          cleanArray.push(...json.cleanArray.map((item: any) => normalizeRow(item)))
        disinfectionArray.length = 0
        if (json.disinfectionArray)
          disinfectionArray.push(...json.disinfectionArray.map((item: any) => normalizeRow(item)))
        inspectionArray.length = 0
        if (json.inspectionArray)
          inspectionArray.push(...json.inspectionArray.map((item: any) => normalizeRow(item)))
      }
      else {
        for (const type of ['clean', 'disinfection', 'inspection'])
          await getTemplateArray(type)
      }
    }
  }
  finally {
    btnLoading.value = false
  }
}

const submit = async () => {
  if (!form.type) {
    toast.error('请选择清洁类型')
    return
  }
  const jsonForm: any = Object.assign({}, form)
  jsonForm.opUser = authStore.user?.nickName ?? ''
  jsonForm.opTime = dayjs().format('YYYY-MM-DD HH:mm:ss')
  jsonForm.cleanArray = cleanArray
  jsonForm.disinfectionArray = disinfectionArray
  jsonForm.inspectionArray = inspectionArray
  btnLoading.value = true
  try {
    const res: ApiResult<MesLot> = await http.put('/production/mesLot', {
      id: mesLot.id,
      cleanJson: JSON.stringify(jsonForm),
    })
    if (res.code === 200) {
      toast.success({
        msg: '提交成功',
        closed() {
          uni.navigateBack().then(() => {
            uni.$emit('refreshMesLot')
            uni.$emit('refreshProcessVerification')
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
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel = null
})
</script>

<template>
  <wd-select-picker
    v-model="form.type"
    v-model:visible="showTypePicker"
    type="radio"
    :columns="typeOptions"
  />
  <wd-select-picker
    v-model="currentRow[currentKey as keyof DfItemEntity] as string | number | boolean | (string | number | boolean)[]"
    v-model:visible="showValuePicker"
    :type="radioFlag ? 'radio' : 'checkbox'"
    :columns="currentOptions"
  />

  <view class="page-wrapper">
    <wd-form :model="form" :title-width="120">
      <wd-form-item
        title="清洁类型"
        prop="type"
        is-link
        :value="getOptionsLabel(typeOptions, form.type) || '请选择'"
        @click="showTypePicker = true"
      />
    </wd-form>

    <view class="section-title">
      <text>清洁</text>
      <wd-icon name="copy" size="16px" color="var(--wot-theme-color)" @click="copyToRemark(cleanArray)" />
    </view>
    <wd-table :data="cleanArray">
      <wd-table-column prop="label" label="步骤" align="center" :width="130" />
      <wd-table-column prop="value" label="标准要求" align="center" :width="240">
        <template #value="{ row }">
          <wd-input v-if="Number(row.type) === 0" v-model="row.value" />
          <view
            v-else
            class="picker-trigger"
            @click="openPicker(row, normalizeOptions(row.options), Number(row.type) === 2, 'value')"
          >
            <text>{{ getPickerDisplay(row.value, normalizeOptions(row.options), Number(row.type) === 2) }}</text>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="remark" label="执行记录" align="center" :width="240">
        <template #value="{ row }">
          <wd-input v-model="row.remark" />
        </template>
      </wd-table-column>
    </wd-table>

    <view class="section-title">
      <text>消毒</text>
      <wd-icon name="copy" size="16px" color="var(--wot-theme-color)" @click="copyToRemark(disinfectionArray)" />
    </view>
    <wd-table :data="disinfectionArray">
      <wd-table-column prop="label" label="步骤" align="center" :width="130" />
      <wd-table-column prop="value" label="标准要求" align="center" :width="240">
        <template #value="{ row }">
          <wd-input v-if="Number(row.type) === 0" v-model="row.value" />
          <view
            v-else
            class="picker-trigger"
            @click="openPicker(row, normalizeOptions(row.options), Number(row.type) === 2, 'value')"
          >
            <text>{{ getPickerDisplay(row.value, normalizeOptions(row.options), Number(row.type) === 2) }}</text>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="remark" label="执行记录" align="center" :width="240">
        <template #value="{ row }">
          <wd-input v-model="row.remark" />
        </template>
      </wd-table-column>
    </wd-table>

    <view class="section-title">
      检查与放行
    </view>
    <wd-table :data="inspectionArray">
      <wd-table-column prop="label" label="检查项目" align="center" :width="130" />
      <wd-table-column prop="standard" label="接受标准" align="center" :width="320">
        <template #value="{ row }">
          <wd-input v-model="row.standard" />
        </template>
      </wd-table-column>
      <wd-table-column prop="value" label="检查结果" align="center" :width="280">
        <template #value="{ row }">
          <view class="picker-trigger" @click="openPicker(row, hgOptions, false, 'value')">
            <text :style="{ color: row.value === '合格' ? 'var(--wot-success-main)' : row.value === '不合格' ? 'var(--wot-danger-main)' : 'var(--wot-text-secondary)' }">
              {{ getPickerDisplay(row.value, hgOptions) }}
            </text>
          </view>
        </template>
      </wd-table-column>
    </wd-table>
  </view>

  <view class="bottom-btn">
    <wd-button :loading="btnLoading" block @click="submit">
      提交
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.page-wrapper {
  padding-bottom: 120rpx;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin: 24rpx 0 16rpx;
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-info-light, #eef3ff);
  border: 1rpx solid var(--wot-border-info, #d8e3ff);
  font-size: 30rpx;
  font-weight: 600;
  color: var(--wot-text-primary, #2f3a52);

  text {
    color: var(--wot-text-primary, #2f3a52);
  }
}

.picker-trigger {
  min-height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 16rpx;
  border-radius: 8rpx;
  color: var(--wot-text-primary, #2f3a52);
  font-size: 26rpx;

  text {
    color: var(--wot-text-primary, #2f3a52);
  }
}

.bottom-btn {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16rpx 24rpx 32rpx;
  background: var(--wot-bg-card, #fff);
  z-index: 10;
}
</style>
