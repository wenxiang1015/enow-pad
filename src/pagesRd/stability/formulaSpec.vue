<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type {
  MaterialFormulaSpec,
  MaterialFormulaSpecItem,
} from '@/types/software/materialFormulaSpec'
import { onLoad } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

definePage({
  name: 'rdStabilityFormulaSpec',
  style: {
    navigationBarTitleText: '配方SPEC',
  },
})

type SpecTab = 't0' | 'normal'

const toast = useGlobalToast()
const pageLoading = ref(false)
const formulaCode = ref('')
const currentTab = ref<SpecTab>('t0')
const t0Items = reactive<MaterialFormulaSpecItem[]>([])
const normalItems = reactive<MaterialFormulaSpecItem[]>([])

const parseItems = (jcxmJson?: string): MaterialFormulaSpecItem[] => {
  if (!jcxmJson)
    return []
  try {
    const arr = JSON.parse(jcxmJson)
    return Array.isArray(arr) ? arr : []
  }
  catch {
    return []
  }
}

/** 与后台 T0 tab 一致：排除卫生/重金属及耐热耐寒 */
const filterT0Items = (items: MaterialFormulaSpecItem[]) =>
  items.filter(i =>
    i.type !== '卫生指标'
    && i.type !== '重金属'
    && i.label !== '耐热'
    && i.label !== '耐寒',
  )

/** 后台：fromType==1 → T0，否则常规 */
const isT0 = (fromType?: string | number | null) =>
  String(fromType) === '1'

const pickLatestItems = (list: MaterialFormulaSpec[], forT0: boolean) => {
  const matched = list.filter(row => isT0(row.fromType) === forT0)
  if (!matched.length)
    return [] as MaterialFormulaSpecItem[]
  // query 已 ORDER BY id DESC，取最新一条
  return parseItems(matched[0].jcxmJson)
}

const loadList = async (id: number) => {
  pageLoading.value = true
  t0Items.length = 0
  normalItems.length = 0
  try {
    const res = await http.get('/formula/spec/list', { formulaId: id }) as ApiResult<MaterialFormulaSpec[]>
    const list = Array.isArray(res?.data) ? res.data : []
    t0Items.push(...filterT0Items(pickLatestItems(list, true)))
    normalItems.push(...pickLatestItems(list, false))
    if (!t0Items.length && normalItems.length)
      currentTab.value = 'normal'
    else if (t0Items.length && !normalItems.length)
      currentTab.value = 't0'
  }
  finally {
    pageLoading.value = false
  }
}

onLoad(async (options) => {
  const id = Number(options?.formulaId)
  formulaCode.value = options?.formulaCode ? decodeURIComponent(String(options.formulaCode)) : ''
  if (!id) {
    toast.error('配方ID缺失')
    return
  }
  if (formulaCode.value) {
    uni.setNavigationBarTitle({
      title: `配方SPEC ${formulaCode.value}`,
    })
  }
  await loadList(id)
})
</script>

<template>
  <view class="page-rd-formula-spec">
    <view v-if="formulaCode" class="meta">
      <text>关联配方: {{ formulaCode }}</text>
    </view>

    <view v-if="pageLoading" class="empty">
      加载中...
    </view>

    <wd-tabs v-else v-model="currentTab">
      <wd-tab title="T0" name="t0">
        <view v-if="!t0Items.length" class="empty">
          暂无 T0 检测项目
        </view>
        <wd-table v-else :data="t0Items" class="spec-table">
          <wd-table-column prop="type" label="类型" align="center" :width="100" />
          <wd-table-column prop="label" label="检测项目" align="center" :width="120" />
          <wd-table-column prop="standard" label="检验标准" :width="200" />
          <wd-table-column prop="methodTemplate" label="检验方法" :width="220">
            <template #value="{ row }">
              {{ row.methodTemplate || row.methodCode || '-' }}
            </template>
          </wd-table-column>
          <wd-table-column prop="standardVal" label="标准值" :width="160" />
          <wd-table-column prop="frequency" label="检验频次" align="center" :width="100" />
        </wd-table>
      </wd-tab>

      <wd-tab title="常规" name="normal">
        <view v-if="!normalItems.length" class="empty">
          暂无常规检测项目
        </view>
        <wd-table v-else :data="normalItems" class="spec-table">
          <wd-table-column prop="type" label="类型" align="center" :width="100" />
          <wd-table-column prop="label" label="检测项目" align="center" :width="120" />
          <wd-table-column prop="standard" label="检验标准" :width="200" />
          <wd-table-column prop="methodTemplate" label="检验方法" :width="220">
            <template #value="{ row }">
              {{ row.methodTemplate || row.methodCode || '-' }}
            </template>
          </wd-table-column>
          <wd-table-column prop="standardVal" label="标准值" :width="160" />
          <wd-table-column prop="frequency" label="检验频次" align="center" :width="100" />
        </wd-table>
      </wd-tab>
    </wd-tabs>
  </view>
</template>

<style scoped lang="scss">
.page-rd-formula-spec {
  padding: 12px 12px 24px;
}

.meta {
  margin-bottom: 12px;
  color: var(--wot-text-secondary, #666);
  font-size: 13px;
}

.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 12px;
  color: var(--wot-text-secondary, #999);
  text-align: center;
}

.spec-table {
  margin-top: 8px;
  --wot-table-cell-padding: 6px 8px;
  --wot-table-cell-font-size: 12px;
}
</style>