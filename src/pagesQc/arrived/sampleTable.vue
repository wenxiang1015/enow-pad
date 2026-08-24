<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { QcArrived } from '@/types/qc/arrived'
import type { QcSample } from '@/types/qc/sample'
import { onLoad } from '@dcloudio/uni-app'
import { computed, nextTick, reactive, ref } from 'vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  buildInspectionRows,
  sampleItemUnit,
  sumInspectionRows,
  type InspectionArrayItem,
} from '@/utils/qc/sampleInspection'
import http from '@/utils/request'
import { resetForm } from '@/utils/tools'

definePage({
  name: 'qcArrivedSampleTable',
  style: {
    navigationBarTitleText: '取样登记',
  },
})

const toast = useGlobalToast()
const btnLoading = ref(false)
const readonly = ref(false)
const inspectionRows = reactive<InspectionArrayItem[]>([])
const form = reactive<QcSample>({
  id: undefined,
  arrivalId: undefined,
  inspectionArray: '',
  qyLabelNums: undefined,
  labelNums: undefined,
  nums: undefined,
  qrCode: '',
  createBy: '',
  createTime: '',
  remark: '',
  e10Id: '',
  docNo: '',
  itemCode: '',
  itemName: '',
  spec: '',
  arrivedNums: undefined,
  lotCode: '',
  mb005: '',
  docName: '',
  ineffectiveDate: '',
  moNo: '',
  factory: '',
})
const arrived = reactive<QcArrived>({
  id: undefined,
  lotCode: '',
  itemCode: '',
  itemName: '',
  factory: '',
  remark: '',
  mb005: '',
  ineffectiveDate: '',
  spec: '',
  docNo: '',
  docName: '',
  nums: undefined,
})

const tableRows = computed(() => [...inspectionRows, { _summary: true, label: '合计' }])

const initArrived = async (arrivedId: number) => {
  const res = await http.get(`/qc/arrived/${arrivedId}`) as ApiResult<QcArrived>
  if (res.code === 200 && res.data) {
    Object.assign(arrived, res.data)
  }
}

const initSample = async (id: number) => {
  const res = await http.get(`/qc/sample/${id}`) as ApiResult<QcSample>
  if (res.code === 200 && res.data) {
    Object.assign(form, res.data)
    if (res.data.arrivalId) {
      await initArrived(res.data.arrivalId)
    }
    inspectionRows.splice(0, inspectionRows.length, ...buildInspectionRows(arrived.mb005 || '', res.data))
    readonly.value = true
  }
}

const computeTotals = async () => {
  await nextTick()
  const totals = sumInspectionRows(inspectionRows)
  form.nums = totals.nums
  form.labelNums = totals.labelNums
}

const submit = async () => {
  await computeTotals()
  const subForm: Record<string, unknown> = {
    id: form.id,
    arrivedId: form.arrivalId ?? arrived.id,
    inspectionArray: JSON.stringify(inspectionRows),
    nums: form.nums,
    labelNums: form.labelNums,
    qyLabelNums: form.qyLabelNums,
    remark: form.remark,
    qrCode: form.qrCode,
  }
  try {
    btnLoading.value = true
    const res = subForm.id != null
      ? await http.put('/qc/sample', subForm) as ApiResult<unknown>
      : await http.post('/qc/sample', subForm) as ApiResult<unknown>
    if (res.code === 200) {
      toast.success('提交成功')
      uni.$emit('refreshQcSample')
      resetForm(form)
      inspectionRows.splice(0, inspectionRows.length)
      uni.navigateBack()
    }
    else {
      toast.error(res.msg || '提交失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

onLoad(async (options) => {
  resetForm(form)
  inspectionRows.splice(0, inspectionRows.length)
  readonly.value = false
  if (options?.id) {
    await initSample(Number(options.id))
  }
  else if (options?.arrivedId) {
    await initArrived(Number(options.arrivedId))
    form.arrivalId = arrived.id
    inspectionRows.splice(0, inspectionRows.length, ...buildInspectionRows(arrived.mb005 || ''))
  }
})
</script>

<template>
  <view class="page-sample-table">
    <view v-if="readonly" class="meta-row">
      {{ form.createTime }} / {{ form.createBy }}
    </view>

    <wd-table :data="tableRows">
      <wd-table-column label="项目" prop="label" width="20%" />
      <wd-table-column prop="nums" label="取样数量" width="40%" >
        <template #value="{ row }">
          <template v-if="row._summary">
            {{ form.nums }}<text v-if="form.nums">{{ sampleItemUnit(arrived.mb005) }}</text>
          </template>
          <text v-else-if="readonly">
            {{ row.nums }}<text v-if="row.nums">{{ sampleItemUnit(arrived.mb005) }}</text>
          </text>
          <wd-input
            v-else
            v-model="row.nums"
            type="number"
            @input="computeTotals"
          />
        </template>
      </wd-table-column>
      <wd-table-column prop="labelNums" label="标签数量" width="40%" >
        <template #value="{ row }">
          <template v-if="row._summary">{{ form.labelNums }}</template>
          <text v-else-if="readonly">{{ row.labelNums }}</text>
          <wd-input
            v-else
            v-model="row.labelNums"
            type="number"
            @input="computeTotals"
          />
        </template>
      </wd-table-column>
    </wd-table>

    <wd-form :model="form" :title-width="100">
      <wd-form-item title="总数标签">
        <wd-input v-model="form.qyLabelNums" type="number" :disabled="readonly" />
      </wd-form-item>
      <wd-form-item title="备注">
        <wd-input v-model="form.remark" :disabled="readonly" />
      </wd-form-item>
    </wd-form>

    <view class="tips">
      <view>提醒:</view>
      <view>1.检验记录的推送，仅为检验数量或抽样数量不为零的情况下发生。</view>
      <view>2.抽样数量不计入取样，不参与入库数量扣除。</view>
    </view>

    <view v-if="!readonly" class="submit-wrapper">
      <wd-button block :loading="btnLoading" @click="submit">
        取样
      </wd-button>
    </view>
  </view>
</template>

<style scoped lang="scss">
.page-sample-table {
  padding: 12px;
}

.meta-row {
  margin-bottom: 12px;
  color: var(--wot-text-secondary);
  font-size: 13px;
}

.tips {
  margin: 12px 0;
  color: var(--wot-danger-main);
  font-size: 12px;
  line-height: 1.6;
}

.submit-wrapper {
  margin-top: 16px;
}
</style>
