<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { E10ArrivalItem } from '@/types/e10/e10ArrivalItem'
import type { QcArrived } from '@/types/qc/arrived'
import type { QcSample } from '@/types/qc/sample'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { zodAdapter } from '@wot-ui/ui'
import dayjs from 'dayjs'
import { computed, reactive, ref } from 'vue'
import { z } from 'zod'
import { useSamplePrint } from '@/composables/qc/useSamplePrint'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  bcpStorageOptions,
  bcStorageOptions,
  cpDefaultCcTj,
  cpStorageOptions,
  factoryOptions,
  getInspectionColumnLabels,
  getInspectionLabelNums,
  getInspectionNums,
  mb005Options,
  sumInspectionNums,
} from '@/utils/qc/sampleInspection'
import http from '@/utils/request'
import { getOptionsLabel, getOptionsLabels, hasPerms, navTo, resetForm } from '@/utils/tools'

definePage({
  name: 'qcArrivedSave',
  style: {
    navigationBarTitleText: '到货取样',
  },
})

const toast = useGlobalToast()
const { printSampleLabels, printSampleLabelsByType } = useSamplePrint()

const current = ref('到货单')
const currentUdf023 = ref('待取样')
const tabItems = ['到货单', '取样记录', '到货记录']
const udf023Tabs = ['待取样', '已取样']
const btnLoading = ref(false)
const pushLoadingId = ref<number>()
const readonly = ref(false)
const addFlag = ref(false)
const showFactoryPicker = ref(false)
const showLotNoPicker = ref(false)
const showWorkDatePicker = ref(false)
const showIneffectiveDatePicker = ref(false)
const currentSampleId = ref<number>()
const formRef = ref()
const lotNoList = reactive<Options[]>([])
const dataArray = reactive<E10ArrivalItem[]>([])
const sampleArray = reactive<QcSample[]>([])
const currentMaterial = ref<{ ccTj: string, gjFlag?: number, gzFlag?: number }>({
  ccTj: '',
  gjFlag: undefined,
  gzFlag: undefined,
})

const form = reactive<QcArrived>({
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
  moNo: '',
  orderNo: '',
  supplierCode: '',
  workDate: '',
  lotNo: '',
  transactionDateStr: '',
  e10ArrivalItemList: [],
})

function toPickerValue(value: string | number | boolean | (string | number | boolean)[]) {
  if (Array.isArray(value)) {
    return String(value[0] ?? '')
  }
  return String(value ?? '')
}

const workDateText = computed(() => formatDateParam(form.workDate))
const ineffectiveDateText = computed(() => formatDateParam(form.ineffectiveDate))

const workDatePickerModel = computed({
  get: () => toDatePickerValue(form.workDate),
  set: (value) => {
    const raw = Array.isArray(value) ? value[0] : value
    form.workDate = formatDateParam(raw as string | number)
  },
})

const ineffectiveDatePickerModel = computed({
  get: () => toDatePickerValue(form.ineffectiveDate),
  set: (value) => {
    const raw = Array.isArray(value) ? value[0] : value
    form.ineffectiveDate = formatDateParam(raw as string | number)
  },
})

const factoryModel = computed({
  get: () => form.factory ?? '',
  set: (value) => { form.factory = toPickerValue(value) },
})

const lotNoModel = computed({
  get: () => form.lotNo ?? '',
  set: (value) => { form.lotNo = toPickerValue(value) },
})

const inspectionColumnLabels = computed(() => getInspectionColumnLabels(form.mb005))

const sampleTableData = computed(() => [...sampleArray, { _summary: true }])

const schema = zodAdapter(
  z.object({
    itemCode: z.string().min(1, '请输入品号'),
    factory: z.string().min(1, '请选择工厂'),
    workDate: z.string().min(1, '请选择到货日期'),
  }) as Parameters<typeof zodAdapter>[0],
)

const filteredArrivalItems = computed(() => {
  return dataArray.filter(i => currentUdf023.value === '已取样' ? i.udf023 === '1' : i.udf023 !== '1')
})

const getMaterialStandard = async () => {
  if (['105', '108'].includes(form.mb005 || '')) {
    // 原料：先用品号查，查不到再用品名查
    let material: any = null
    if (form.itemCode) {
      const ylRes = await http.get(`/qc/qcMaterialTest/${form.itemCode}`) as ApiResult<any>
      if (ylRes.code === 200 && ylRes.data) {
        material = ylRes.data
      }
    }
    if (!material && form.itemName) {
      const nameRes = await http.get(`/qc/qcMaterialTest/getItemName/${encodeURIComponent(form.itemName)}`) as ApiResult<any>
      if (nameRes.code === 200 && nameRes.data) {
        material = nameRes.data
      }
    }
    if (material) {
      currentMaterial.value.ccTj = material.storageConditions
      currentMaterial.value.gjFlag = material.isSpec
      currentMaterial.value.gzFlag = material.isValuable
    }
  }
}

const getArrivalList = async () => {
  const params = {
    itemCode: form.itemCode,
    lotCode: form.lotCode,
  }
  const array = await http.post('/e10/allArrival', params) as E10ArrivalItem[]
  dataArray.length = 0
  if (Array.isArray(array)) {
    dataArray.push(...array)
  }
  if (dataArray.length === 0 && form.mb005 === '104') {
    const bcArray = await http.post('/e10/allArrivalBySapBc', params) as E10ArrivalItem[]
    if (Array.isArray(bcArray) && bcArray.length) {
      dataArray.push(...bcArray)
    }
  }
}

const lotNoChange = async () => {
  if (!form.lotNo) {
    return
  }
  if (!form.moNo) {
    const arr = form.lotNo.split('-')
    form.moNo = `${arr[0]}-${arr[1]}`
  }
  if (!form.factory) {
    const res = await http.get(`/production/mesLotActual/getByLotNo/${form.lotNo}`) as ApiResult<any>
    if (res.code === 200 && res.data) {
      form.factory = res.data.factory === 'COMPANY_YN' ? '0' : '1'
    }
  }
}

const getDataOptions = async (target: QcArrived) => {
  if (!['101', '102', '103'].includes(target.mb005 || '')) {
    return
  }
  const array = await http.get('/mes/allLot', { productno: target.itemCode }) as Array<{ baselotno: string }>
  lotNoList.length = 0
  const pushLot = (item: { baselotno: string }) => {
    lotNoList.push({ label: item.baselotno, value: item.baselotno })
  }
  if (target.moNo) {
    const moNos = target.moNo.split(',')
    for (const item of array || []) {
      const arr = item.baselotno.split('-')
      if (moNos.includes(`${arr[0]}-${arr[1]}`)) {
        pushLot(item)
      }
    }
  }
  else {
    for (const item of array || []) {
      pushLot(item)
    }
  }
  if (lotNoList.length === 1) {
    form.lotNo = String(lotNoList[0].value)
    await lotNoChange()
  }
}

const searchItemLot = async () => {
  if (!form.itemCode || !form.lotCode) {
    return
  }
  const res = await http.post('/e10/getItemLot', {
    itemCode: form.itemCode,
    lotCode: form.lotCode,
  }) as ApiResult<any>
  if (res.code === 200 && res.data) {
    const data = res.data
    if (data.ineffectiveDate !== '9998-12-31' && data.ineffectiveDate !== '1900-01-01') {
      form.ineffectiveDate = data.ineffectiveDate
      form.effectiveDate = data.effectiveDate
    }
  }
  else {
    toast.error('未找到对应批号信息')
  }
}

const searchItem = async () => {
  if (!form.itemCode) {
    return
  }
  const res = await http.get(`/e10/getItem/${form.itemCode}`) as ApiResult<any>
  if (res.code === 200 && res.data) {
    form.itemName = res.data.itemName
    form.mb005 = res.data.mb005
    await getDataOptions(form)
  }
  else {
    toast.error('未找到对应品号信息')
  }
}

const initData = async () => {
  if (!form.itemCode || !form.lotCode) {
    return
  }
  await searchItem()
  await searchItemLot()
  if (['104', '105', '107', '108', '109'].includes(form.mb005 || '')) {
    await getArrivalList()
    for (const item of dataArray) {
      if (item.warehouseName?.includes('宜侬')) {
        form.factory = '0'
        break
      }
      if (item.warehouseName?.includes('瀛彩')) {
        form.factory = '1'
        break
      }
    }
    let nums = 0
    const docNoSet = new Set<string>()
    const docNameSet = new Set<string>()
    const specSet = new Set<string>()
    const remarkSet = new Set<string>()
    const moNoSet = new Set<string>()
    const orderNoSet = new Set<string>()
    const transactionDateSet = new Set<string>()
    const arr = dataArray.filter(i => i.udf023 !== '1')
    for (const item of arr) {
      if (item.nums) {
        nums += Number(item.nums) || 0
      }
      if (item.docNo) {
        docNoSet.add(item.docNo)
      }
      if (item.docName) {
        docNameSet.add(item.docName)
      }
      if (item.spec) {
        specSet.add(item.spec)
      }
      if (item.remark) {
        remarkSet.add(item.remark)
      }
      if (item.moNo) {
        moNoSet.add(item.moNo)
      }
      if (item.orderNo) {
        orderNoSet.add(item.orderNo)
      }
      if (item.transactionDate) {
        transactionDateSet.add(item.transactionDate)
      }
    }
    form.nums = nums
    form.docNo = Array.from(docNoSet).join(',')
    form.docName = Array.from(docNameSet).join(',')
    form.moNo = Array.from(moNoSet).join(',')
    form.orderNo = Array.from(orderNoSet).join(',')
    form.transactionDateStr = Array.from(transactionDateSet).join(',')
    if (!form.spec) {
      form.spec = Array.from(specSet).join(',')
    }
    if (!form.remark) {
      form.remark = Array.from(remarkSet).join(',')
    }
    form.e10ArrivalItemList = arr
    if (['105', '108'].includes(form.mb005 || '')) {
      const supplierCodeSet = new Set<string>()
      for (const item of arr) {
        if (item.udf024 === '405') {
          const res = await http.get(`/e10/supplierByOrderNo/${item.orderNo}`) as ApiResult<any>
          if (res.code === 200 && res.data) {
            supplierCodeSet.add(res.data.supplierCode)
          }
        }
        else {
          const res = await http.get('/purchase/orderGoods/supplierByProductNoAndDocNo', {
            docNo: item.orderNo,
            goodsNo: form.itemCode,
          }) as ApiResult<any>
          if (res.code === 200 && res.data) {
            supplierCodeSet.add(res.data.code)
          }
        }
      }
      form.supplierCode = Array.from(supplierCodeSet).join(',')
      await getMaterialStandard()
    }
  }
  await getDataOptions(form)
}

const init = async (id: number) => {
  const res = await http.get(`/qc/arrived/${id}`) as ApiResult<QcArrived>
  if (res.code === 200 && res.data) {
    await getDataOptions(res.data)
    Object.assign(form, res.data)
    await getArrivalList()
    if (['105', '108'].includes(form.mb005 || '')) {
      await getMaterialStandard()
    }
  }
}

const getSampleList = async () => {
  if (!form.id) {
    return
  }
  const array = await http.get('/qc/sample/all', { arrivedId: form.id }) as QcSample[]
  sampleArray.length = 0
  if (Array.isArray(array) && array.length) {
    sampleArray.push(...array)
  }
}

const submit = async () => {
  if (!form.itemName) {
    toast.error('品名不能为空')
    return
  }
  const formRes = await formRef.value?.validate()
  if (!formRes?.valid) {
    return
  }
  try {
    btnLoading.value = true
    const subForm = { ...form }
    const res = subForm.id != null
      ? await http.put('/qc/arrived', subForm) as ApiResult<{ id: number }>
      : await http.post('/qc/arrived', subForm) as ApiResult<{ id: number }>
    if (res.code === 200) {
      toast.success('提交成功')
      if (res.data?.id) {
        await init(res.data.id)
      }
      else if (subForm.id) {
        await init(subForm.id)
      }
      await getSampleList()
    }
    else {
      toast.error(res.msg || '提交失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

const navToSampleAdd = () => {
  navTo(`/pagesQc/arrived/sampleTable?arrivedId=${form.id}`)
}

const delSample = async () => {
  if (!currentSampleId.value) {
    return
  }
  const res = await http.delete(`/qc/sample/${currentSampleId.value}`) as ApiResult<unknown>
  if (res.code === 200) {
    toast.success('删除成功')
    await getSampleList()
  }
  else {
    toast.error(res.msg || '删除失败')
  }
}

const showDelConfirm = (id: number) => {
  currentSampleId.value = id
  uni.showModal({
    title: '通知',
    content: '是否确认删除?',
    success: async (modalRes) => {
      if (modalRes.confirm) {
        await delSample()
      }
    },
  })
}

const pushInspectionRecord = async (item: QcSample) => {
  if (!item.id) {
    return
  }
  try {
    pushLoadingId.value = item.id
    const res = await http.put('/qc/sample/pushInspection', { id: item.id }) as ApiResult<unknown>
    if (res.code === 200) {
      toast.success('推送成功')
      await getSampleList()
    }
    else {
      toast.error(res.msg || '推送失败')
    }
  }
  finally {
    pushLoadingId.value = undefined
  }
}

const toInspection = (item: QcSample) => {
  const mb005 = item.mb005
  if (['105', '108'].includes(mb005 || '')) {
    navTo(`/pagesQc/productInspection/rawMaterial/detail?id=${item.inspectionId}&itemCode=${item.itemCode}&mode=edit`)
  }
  else if (['104', '107', '109'].includes(mb005 || '')) {
    navTo(`/pagesQc/productInspection/packaging/detail?id=${item.inspectionId}&itemCode=${item.itemCode}&mode=edit`)
  }
  else if (mb005 === '103') {
    navTo(`/pagesQc/productInspection/semiFinished/detail?id=${item.inspectionId}&itemCode=${item.itemCode}&mode=edit`)
  }
  else if (['101', '102'].includes(mb005 || '')) {
    navTo(`/pagesQc/productInspection/finishedProduct/detail?id=${item.inspectionId}&itemCode=${item.itemCode}&mode=edit`)
  }
}

const enrichSampleForPrint = async (data: QcSample) => {
  if (['105', '108'].includes(data.mb005 || '')) {
    // 原料：先用品号查，查不到再用品名查
    let material: any = null
    if (form.itemCode) {
      const ylRes = await http.get(`/qc/qcMaterialTest/${form.itemCode}`) as ApiResult<any>
      if (ylRes.code === 200 && ylRes.data) {
        material = ylRes.data
      }
    }
    if (!material && form.itemName) {
      const nameRes = await http.get(`/qc/qcMaterialTest/getItemName/${encodeURIComponent(form.itemName)}`) as ApiResult<any>
      if (nameRes.code === 200 && nameRes.data) {
        material = nameRes.data
      }
    }
    if (material) {
      data.ccTj = material.storageConditions
      data.gjFlag = material.isSpec
      data.gzFlag = material.isValuable
    }
  }
  if (['104', '107', '109'].includes(data.mb005 || '')) {
    const ylRes = await http.get(`/qc/bcStandard/${form.itemCode}`) as ApiResult<any>
    if (ylRes.code === 200 && ylRes.data) {
      data.ccTj = getOptionsLabels(bcStorageOptions, ylRes.data.ccTj)
    }
  }
  if (data.mb005 === '103') {
    const ylRes = await http.get(`/qc/bcpStandard/${form.itemCode}`) as ApiResult<any>
    if (ylRes.code === 200 && ylRes.data) {
      data.ccTj = getOptionsLabels(bcpStorageOptions, ylRes.data.ccTj)
    }
  }
  if (['101', '102'].includes(data.mb005 || '')) {
    const ylRes = await http.get(`/qc/cpStandard/${form.itemCode}`) as ApiResult<any>
    const ccTj = (ylRes.code === 200 && ylRes.data?.ccTj) ? ylRes.data.ccTj : cpDefaultCcTj
    data.ccTj = getOptionsLabels(cpStorageOptions, ccTj)
  }
  return data
}

const printLabel = async (id: number) => {
  btnLoading.value = true
  try {
    const res = await http.get(`/qc/sample/${id}`) as ApiResult<QcSample>
    if (res.code === 200 && res.data) {
      const data = await enrichSampleForPrint({ ...res.data })
      await printSampleLabels(data, form.supplierCode)
    }
  }
  finally {
    btnLoading.value = false
  }
}

const printLabelByType = async (id: number | undefined, label: string) => {
  if (!id) {
    return
  }
  btnLoading.value = true
  try {
    const res = await http.get(`/qc/sample/${id}`) as ApiResult<QcSample>
    if (res.code === 200 && res.data) {
      const data = await enrichSampleForPrint({ ...res.data })
      await printSampleLabelsByType(data, label, form.supplierCode)
    }
  }
  finally {
    btnLoading.value = false
  }
}

onLoad(async (options) => {
  resetForm(form)
  currentMaterial.value = { ccTj: '', gjFlag: undefined, gzFlag: undefined }
  form.workDate = dayjs().format('YYYY-MM-DD HH:mm:ss')
  let add = true
  if (options?.id) {
    await init(Number(options.id))
    await getSampleList()
    add = false
  }
  if (options?.itemCode && options?.lotCode) {
    form.itemCode = String(options.itemCode)
    form.lotCode = String(options.lotCode)
    await initData()
    add = false
  }
  addFlag.value = add
  readonly.value = options?.readonly === '1'
  uni.$on('refreshQcSample', getSampleList)
})

onUnload(() => {
  uni.$off('refreshQcSample')
  uni.$emit('refreshQcArrived')
})
</script>

<template>
  <view class="page-qc-arrived-save">
    <wd-segmented v-model:value="current" :options="tabItems" />

    <view v-show="current === '到货单'" class="tab-panel">
      <view class="info-card">
        <view v-if="addFlag" class="info-row">
          <text class="label">
            批号
          </text>
          <wd-input v-model="form.lotCode" placeholder="请输入批号">
            <template #suffix>
              <wd-icon name="search-line" color="var(--wot-color-theme, #4d80f0)" @click="initData" />
            </template>
          </wd-input>
        </view>
        <view v-else class="info-row">
          <text class="label">
            批号
          </text>
          <view class="value">
            {{ form.lotCode }}
          </view>
        </view>
        <view class="info-row">
          <text class="label">
            品名
          </text>
          <view class="value-wrap">
            <wd-tag v-if="currentMaterial.gjFlag === 1" type="success">
              关键
            </wd-tag>
            <wd-tag v-if="currentMaterial.gzFlag === 1" type="warning">
              贵重
            </wd-tag>
            <view class="value">
              {{ form.itemName }}
            </view>
          </view>
        </view>
        <view v-if="form.lotCode" class="info-row">
          <text class="label">
            单据日期
          </text>
          <view class="value">
            {{ form.transactionDateStr }}
          </view>
        </view>
        <template v-if="form.lotCode">
          <view class="info-row">
            <text class="label">
              单据名称
            </text>
            <view class="value">
              {{ form.docName }}
            </view>
          </view>
          <view class="info-row">
            <text class="label">
              单号
            </text>
            <view class="value">
              {{ form.docNo }}
            </view>
          </view>
          <view v-if="['101', '102', '103'].includes(form.mb005 || '')" class="info-row">
            <text class="label">
              关联工单
            </text>
            <view class="value">
              {{ form.moNo }}
            </view>
          </view>
          <view v-else class="info-row">
            <text class="label">
              关联订单
            </text>
            <view class="value">
              {{ form.orderNo }}
            </view>
          </view>
          <view class="info-row">
            <text class="label">
              到货数量
            </text>
            <view class="value">
              {{ form.nums }}
            </view>
          </view>
          <view v-if="['105', '108'].includes(form.mb005 || '')" class="info-row">
            <text class="label">
              原料供应商
            </text>
            <view class="value">
              {{ form.supplierCode }}
            </view>
          </view>
          <view class="info-row">
            <text class="label">
              备注
            </text>
            <view class="value">
              {{ form.remark }}
            </view>
          </view>
        </template>
      </view>

      <wd-form ref="formRef" :model="form" :schema="schema" :title-width="110">
        <wd-form-item v-if="!form.lotCode || addFlag" title="品号" prop="itemCode">
          <wd-input v-model="form.itemCode">
            <template #suffix>
              <wd-icon name="search-line" color="var(--wot-color-theme, #4d80f0)" @click="searchItem" />
            </template>
          </wd-input>
        </wd-form-item>
        <wd-form-item title="规格">
          <wd-input v-model="form.spec" />
        </wd-form-item>
        <wd-form-item
          title="工厂"
          prop="factory"
          :value="getOptionsLabel(factoryOptions, form.factory || '')"
          is-link
          @click="showFactoryPicker = true"
        />
        <wd-form-item
          v-if="['101', '102', '103'].includes(form.mb005 || '')"
          title="到货日期"
          prop="workDate"
          is-link
          :value="workDateText"
          @click="showWorkDatePicker = true"
        />
        <wd-form-item
          title="有效日期"
          is-link
          :value="ineffectiveDateText"
          @click="showIneffectiveDatePicker = true"
        />
        <wd-form-item
          v-if="['101', '102', '103'].includes(form.mb005 || '')"
          title="mes生产批"
          :value="form.lotNo"
          is-link
          @click="showLotNoPicker = true"
        />
      </wd-form>

      <wd-button v-if="!readonly" block :loading="btnLoading" @click="submit">
        保存到货单
      </wd-button>
    </view>

    <view v-show="current === '取样记录' && form.id" class="tab-panel">
      <view class="toolbar">
        <wd-button size="small" @click="navToSampleAdd">
          新增取样
        </wd-button>
      </view>

      <AppTable :data="sampleTableData">
        <wd-table-column prop="createBy" label="取样人" :width="100">
          <template #value="{ row }">
            {{ row._summary ? '合计' : row.createBy }}
          </template>
        </wd-table-column>
        <wd-table-column v-if="['101', '102'].includes(form.mb005 || '')" prop="inspectionFlag" label="推送检验" :width="100">
          <template #value="{ row }">
            <template v-if="!row._summary">
              <text v-if="row.inspectionFlag === '1'" class="pushed-tag">
                已推送
              </text>
              <wd-button
                v-else
                size="small"
                :loading="pushLoadingId === row.id"
                @click="pushInspectionRecord(row)"
              >
                推送
              </wd-button>
            </template>
          </template>
        </wd-table-column>
        <wd-table-column
          v-for="label in inspectionColumnLabels"
          :key="label"
          :prop="label"
          :label="label"
          :width="90"
        >
          <template #value="{ row }">
            <text
              v-if="!row._summary && getInspectionLabelNums(row, label) > 0"
              class="clickable-num"
              @click="printLabelByType(row.id, label)"
            >
              {{ getInspectionNums(row, label) }}
            </text>
            <text v-else>
              {{ row._summary ? sumInspectionNums(sampleArray, label) : getInspectionNums(row, label) }}
            </text>
          </template>
        </wd-table-column>
        <wd-table-column prop="createTime" label="取样时间" :width="200">
          <template #value="{ row }">
            {{ row._summary ? '' : row.createTime }}
          </template>
        </wd-table-column>
        <AppTableActionsColumn :width="180">
          <template #default="{ row }">
            <template v-if="!row._summary">
              <wd-icon name="printer" @click="printLabel(row.id)" />
              <wd-icon
                v-if="hasPerms('qc:sample:remove')"
                name="edit"
                @click="navTo(`/pagesQc/arrived/sampleTable?id=${row.id}`)"
              />
              <wd-icon
                v-if="hasPerms('qc:sample:remove')"
                name="delete"
                @click="showDelConfirm(row.id)"
              />
              <wd-icon v-if="row.inspectionId" name="list" @click="toInspection(row)" />
            </template>
          </template>
        </AppTableActionsColumn>
      </AppTable>
    </view>

    <view v-show="current === '到货记录'" class="tab-panel">
      <wd-segmented v-model:value="currentUdf023" :options="udf023Tabs" />
      <wd-table :data="filteredArrivalItems">
        <wd-table-column prop="docName" label="单据名称" :width="120" />
        <wd-table-column prop="docNo" label="单据编号" :width="140" />
        <wd-table-column prop="mb005" label="物料类别" :width="100">
          <template #value="{ row }">
            {{ getOptionsLabel(mb005Options, row.mb005) }}
          </template>
        </wd-table-column>
        <wd-table-column prop="itemCode" label="品号" :width="100" />
        <wd-table-column prop="itemName" label="品名" :width="180" />
        <wd-table-column prop="spec" label="规格" :width="100" />
        <wd-table-column prop="lotCode" label="批号" :width="120" />
        <wd-table-column prop="transactionDate" label="单据日期" :width="120" />
        <wd-table-column prop="nums" label="数量" :width="80" />
        <wd-table-column prop="moNo" label="关联工单" :width="120" />
        <wd-table-column prop="orderNo" label="关联订单" :width="120" />
        <wd-table-column prop="ineffectiveDate" label="有效期" :width="120" />
        <wd-table-column prop="udf023" label="是否取样" :width="90">
          <template #value="{ row }">
            {{ row.udf023 === '1' ? '已取' : '未取' }}
          </template>
        </wd-table-column>
      </wd-table>
    </view>

    <wd-datetime-picker
      v-model="workDatePickerModel"
      v-model:visible="showWorkDatePicker"
      type="date"
    />
    <wd-datetime-picker
      v-model="ineffectiveDatePickerModel"
      v-model:visible="showIneffectiveDatePicker"
      type="date"
    />
    <wd-select-picker
      v-model="factoryModel"
      v-model:visible="showFactoryPicker"
      type="radio"
      :columns="factoryOptions"
    />
    <wd-select-picker
      v-model="lotNoModel"
      v-model:visible="showLotNoPicker"
      type="radio"
      :columns="lotNoList"
      @confirm="lotNoChange"
    />
  </view>
</template>

<style scoped lang="scss">
.page-qc-arrived-save {
  padding: 12px;
}

.tab-panel {
  margin-top: 12px;
}

.info-card,
.toolbar {
  margin-bottom: 12px;
}

.info-card {
  padding: 12px;
  background: var(--wot-filled-oppo);
  border-radius: 8px;
}

.info-row {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 10px;

  .label {
    width: 88px;
    color: var(--wot-text-auxiliary);
    flex-shrink: 0;
  }

  .value {
    flex: 1;
    color: var(--wot-text-main);
    word-break: break-all;
    line-height: 1.5;
  }

  // 与下方 wd-form-item 内输入框一致：占满剩余宽度，suffix 图标靠右
  :deep(.wd-input) {
    flex: 1;
    width: 0;
  }
}

.value-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.pushed-tag {
  color: var(--wot-success-main);
}

.clickable-num {
  color: var(--wot-color-theme);
  text-decoration: underline;
}
</style>
