<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { SimpleFileItem } from '@/types/common/simpleFileItem'
import type { JcYqItem, MaterialInspectionItem, QcMaterialRecord } from '@/types/qc/materialRecord'
import { onLoad } from '@dcloudio/uni-app'
import { nextTick, reactive, ref } from 'vue'
import InspectionItemList from '@/pagesQc/components/InspectionItemList.vue'
import MicrobeRecordList from '@/pagesQc/components/MicrobeRecordList.vue'
import QcPanel from '@/pagesQc/components/QcPanel.vue'
import SampleDetailPanel from '@/pagesQc/components/SampleDetailPanel.vue'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'
import { loadMaterialRecordItemArray, parseImgs } from '@/utils/qc/materialInspection'
import { resetForm } from '@/utils/tools'

definePage({
  name: 'qcMaterialRecordSave',
  style: {
    navigationBarTitleText: '原料检验记录',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)
const inspectionTab = ref('常规')
const sampleDetailRef = ref<InstanceType<typeof SampleDetailPanel>>()
const microbeRecordRef = ref<InstanceType<typeof MicrobeRecordList>>()
const form = reactive<QcMaterialRecord>({})
const itemArray = ref<MaterialInspectionItem[]>([])
const jcYqList = reactive<JcYqItem[]>([])
const imgs = ref<SimpleFileItem[]>([])

const reset = () => {
  resetForm(form)
  itemArray.value = []
  imgs.value = []
  sampleDetailRef.value?.reset()
}

const init = async (id: number) => {
  loading.loading('加载中...')
  try {
    const res = await http.get(`/qc/materialRecord/${id}`) as ApiResult<QcMaterialRecord>
    if (res.code !== 200 || !res.data) {
      toast.error(res.msg || '加载失败')
      return
    }
    Object.assign(form, res.data)
    imgs.value = parseImgs(res.data.imgs)
    itemArray.value = await loadMaterialRecordItemArray(res.data)
    await nextTick()
    if (res.data.sampleId)
      await sampleDetailRef.value?.init(res.data.sampleId)
    await microbeRecordRef.value?.loadData()
  }
  finally {
    loading.close()
  }
}

const buildSamplePayload = () => {
  if (!form.sampleId || !sampleDetailRef.value?.getSubmitData)
    return null
  return sampleDetailRef.value.getSubmitData()
}

const submit = async () => {
  btnLoading.value = true
  try {
    const payload = {
      ...form,
      imgs: JSON.stringify(imgs.value),
      files: form.files || '[]',
      itemArray: JSON.stringify(itemArray.value),
    }
    const res = await http.put('/qc/materialRecord', payload) as ApiResult<unknown>
    if (res.code !== 200) {
      toast.error(res.msg || '保存失败')
      return
    }
    const samplePayload = buildSamplePayload()
    if (samplePayload) {
      const sampleRes = await http.put('/qc/sample', samplePayload) as ApiResult<unknown>
      if (sampleRes.code !== 200) {
        toast.error(sampleRes.msg || '取样信息保存失败')
        return
      }
    }
    toast.success('修改成功')
    uni.$emit('refreshQcMaterialRecord')
    uni.navigateBack()
  }
  finally {
    btnLoading.value = false
  }
}

onLoad(async (options) => {
  reset()
  const yqRes = await http.get('/qc/jcyq/all') as JcYqItem[]
  jcYqList.splice(0, jcYqList.length, ...(Array.isArray(yqRes) ? yqRes : []))
  if (options?.id)
    await init(Number(options.id))
})
</script>

<template>
  <view class="page-material-save">
    <QcPanel title="基础信息">
      <SampleDetailPanel ref="sampleDetailRef" :record="form" />
    </QcPanel>

    <QcPanel title="可视化信息">
      <view class="qc-section-title">
        图片
      </view>
      <ImageUpload v-model="imgs" />
    </QcPanel>

    <QcPanel title="检验明细">
      <wd-tabs v-model="inspectionTab">
        <wd-tab title="常规">
          <InspectionItemList
            v-model="itemArray"
            v-model:loading="btnLoading"
            :item-name="form.itemName"
            :item-code="form.itemCode"
            :jc-yq-list="jcYqList"
          />
        </wd-tab>
        <wd-tab title="微生物">
          <MicrobeRecordList
            ref="microbeRecordRef"
            :item-code="form.itemCode"
            :lot-code="form.lotCode"
          />
        </wd-tab>
      </wd-tabs>
    </QcPanel>

    <view class="submit-wrapper">
      <wd-button block :loading="btnLoading" @click="submit">
        保存
      </wd-button>
    </view>
  </view>
</template>

<style scoped lang="scss">
@use '@/pagesQc/components/styles/qc-common.scss' as *;

.page-material-save {
  padding: 12px;
  padding-bottom: 80px;
}

.submit-wrapper {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 12px;
  background: var(--wot-bg, #fff);
  box-shadow: 0 -4px 12px rgba(0, 0, 0, 0.06);
}
</style>
