<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { WeightEquipment, WeightEquipmentItem } from '@/types/production/weightEquipment'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'
import { getOptionsLabel } from '@/utils/tools'
import { resolvePageQueryId } from '@/utils/pageContext'

definePage({
  name: 'weightEquipmentSave',
  style: {
    navigationBarTitleText: '称量设备登记',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)
const showUnitPicker = ref(false)
const itemArray = ref<WeightEquipmentItem[]>([])

const unitOptions: Options[] = [
  { label: 'kg', value: 'kg' },
  { label: 'g', value: 'g' },
]

const form = reactive<WeightEquipment>({
  id: undefined,
  code: '',
  upperLimit: undefined,
  lowerLimit: undefined,
  mpe: undefined,
  unit: 'kg',
  remark: '',
})

const unitPickerValue = computed({
  get: () => form.unit ?? 'kg',
  set: (value: string | number) => {
    form.unit = String(value ?? 'kg')
  },
})

const unitText = computed(() => getOptionsLabel(unitOptions, form.unit ?? 'kg') || form.unit || '')

const addItem = () => {
  itemArray.value.push({
    code: '',
    weight: undefined,
    unit: form.unit || 'kg',
  })
}

const delItem = (index: number) => {
  itemArray.value.splice(index, 1)
}

const init = async (id: number) => {
  if (!id)
    return
  loading.loading('加载中...')
  try {
    const res = await http.get<ApiResult<WeightEquipment>>(`/production/weightEquipment/${id}`)
    if (res.code === 200 && res.data) {
      Object.assign(form, {
        id: res.data.id,
        code: res.data.code || '',
        upperLimit: res.data.upperLimit,
        lowerLimit: res.data.lowerLimit,
        mpe: res.data.mpe,
        unit: res.data.unit || 'kg',
        remark: res.data.remark || '',
      })
      if (res.data.itemArray) {
        try {
          itemArray.value = JSON.parse(res.data.itemArray)
        }
        catch {
          itemArray.value = []
        }
      }
      else {
        itemArray.value = []
      }
    }
  }
  finally {
    loading.close()
  }
}

const submit = async () => {
  if (!form.code?.trim()) {
    toast.error('请输入编号')
    return
  }
  if (form.upperLimit === undefined || form.upperLimit === '') {
    toast.error('请输入上限')
    return
  }
  if (form.lowerLimit === undefined || form.lowerLimit === '') {
    toast.error('请输入下限')
    return
  }
  if (form.mpe === undefined || form.mpe === '') {
    toast.error('请输入允差')
    return
  }

  btnLoading.value = true
  try {
    const payload: WeightEquipment = {
      ...form,
      itemArray: JSON.stringify(itemArray.value),
    }
    const res: ApiResult<unknown> = form.id
      ? await http.put('/production/weightEquipment', payload)
      : await http.post('/production/weightEquipment', payload)

    if (res.code === 200) {
      toast.success({
        msg: form.id ? '修改成功' : '新增成功',
        closed() {
          uni.navigateBack().then(() => {
            uni.$emit('refreshWeightEquipment')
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

onLoad((options) => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)

  const id = resolvePageQueryId(options as Record<string, unknown>)
  if (id)
    void init(id)
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel = null
})
</script>

<template>
  <wd-select-picker
    v-model="unitPickerValue"
    v-model:visible="showUnitPicker"
    type="radio"
    :columns="unitOptions"
  />

  <wd-form :model="form" :title-width="110">
    <wd-form-item title="编号" prop="code">
      <wd-input v-model="form.code" placeholder="请输入编号" />
    </wd-form-item>
    <wd-form-item title="上限" prop="upperLimit">
      <view class="input-with-unit">
        <wd-input v-model="form.upperLimit" type="digit" placeholder="请输入上限" />
        <wd-button size="small" plain @click="showUnitPicker = true">
          {{ unitText }}
        </wd-button>
      </view>
    </wd-form-item>
    <wd-form-item title="下限" prop="lowerLimit">
      <view class="input-with-unit">
        <wd-input v-model="form.lowerLimit" type="digit" placeholder="请输入下限" />
        <wd-button size="small" plain @click="showUnitPicker = true">
          {{ unitText }}
        </wd-button>
      </view>
    </wd-form-item>
    <wd-form-item title="允差" prop="mpe">
      <view class="input-with-unit">
        <wd-input v-model="form.mpe" type="digit" placeholder="请输入允差" />
        <wd-button size="small" plain @click="showUnitPicker = true">
          {{ unitText }}
        </wd-button>
      </view>
    </wd-form-item>

    <view class="weight-spec-section">
      <view class="section-header">
        <view class="section-title">
          码码规格
        </view>
        <wd-button size="small" plain @click="addItem">
          添加码码
        </wd-button>
      </view>

      <wd-table :data="itemArray">
        <wd-table-column prop="code" label="删除" align="center" :width="60">
          <template #value="{ index }">
            <wd-icon name="minus-circle" color="var(--wot-error-main)" @click="delItem(index)" />
          </template>
        </wd-table-column>
        <wd-table-column prop="code" label="编号" align="center" :width="160">
          <template #value="{ row }">
            <wd-input v-model="row.code" placeholder="请输入编号" />
          </template>
        </wd-table-column>
        <wd-table-column prop="weight" label="重量" align="center" :width="180">
          <template #value="{ row }">
            <view class="input-with-unit">
              <wd-input v-model="row.weight" type="digit" placeholder="请输入重量" />
              <text class="unit-text">{{ row.unit || form.unit || 'kg' }}</text>
            </view>
          </template>
        </wd-table-column>
      </wd-table>
    </view>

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
.section-title {
  padding-left: 12rpx;
  border-left: 8rpx solid var(--wot-theme-color, #007aff);
  font-size: 28rpx;
  font-weight: 600;
  color: var(--wot-text-primary, #333);
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 20rpx 0 12rpx;
}

.weight-spec-section {
  margin-bottom: 20rpx;
}

.input-with-unit {
  display: flex;
  align-items: center;
  gap: 12rpx;
  width: 100%;
}

.unit-text {
  flex-shrink: 0;
  font-size: 28rpx;
  color: var(--wot-text-secondary, #969799);
}

.bottom-btn {
  margin-top: 40rpx;
  padding: 0 24rpx 40rpx;
}
</style>
