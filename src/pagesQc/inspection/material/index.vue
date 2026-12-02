<script setup lang="ts">
import type { TableData } from '@/types/common/tableData'
import type { QcMaterialRecord } from '@/types/qc/materialRecord'
import { onLoad, onPullDownRefresh, onUnload } from '@dcloudio/uni-app'
import { reactive, ref } from 'vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import http from '@/utils/request'
import { hasPerms, navTo } from '@/utils/tools'

definePage({
  name: 'qcMaterialRecordList',
  style: {
    navigationBarTitleText: '原料检验记录',
    enablePullDownRefresh: true,
  },
})

const toast = useGlobalToast()
const { isLandscape } = useIsLandscape()
const showSearch = ref(false)
const btnLoading = ref(false)
const total = ref(0)
const dataArray = reactive<QcMaterialRecord[]>([])
const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  itemCode: '',
  itemName: '',
  lotCode: '',
})

const conclusionIcon = (value?: string) => {
  if (value === '合格')
    return { icon: 'check', color: 'var(--wot-success-main)' }
  if (value === '不合格')
    return { icon: 'close', color: 'var(--wot-danger-main)' }
  if (value === '未检测')
    return { icon: 'clock', color: 'var(--wot-warning-main)' }
  return null
}

const formatHandleTime = (value?: string) => {
  if (!value)
    return ''
  return String(value).slice(0, 10)
}

const getList = async () => {
  btnLoading.value = true
  try {
    const listRes = await http.get('/qc/materialRecord/list', { ...queryParams }) as TableData<QcMaterialRecord>
    dataArray.length = 0
    dataArray.push(...(listRes?.rows || []))
    total.value = listRes?.total || 0
  }
  finally {
    btnLoading.value = false
  }
}

const handleQuery = async () => {
  queryParams.pageNum = 1
  await getList()
}

const resetQuery = async () => {
  queryParams.itemCode = ''
  queryParams.itemName = ''
  queryParams.lotCode = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const toEdit = (row: QcMaterialRecord) => {
  if (!hasPerms('qc:materialRecord:edit')) {
    toast.warning('暂无修改权限')
    return
  }
  if (!row.id) {
    toast.error('记录ID缺失')
    return
  }
  navTo(`/pagesQc/inspection/material/save?id=${row.id}`)
}

onLoad(async () => {
  uni.$on('refreshQcMaterialRecord', getList)
  await getList()
})

onUnload(() => {
  uni.$off('refreshQcMaterialRecord')
})

onPullDownRefresh(async () => {
  await getList()
  uni.stopPullDownRefresh()
})
</script>

<template>
  <view class="page-material-record">
    <view class="toolbar">
      <wd-button size="small" plain @click="showSearch = !showSearch">
        {{ showSearch ? '收起筛选' : '展开筛选' }}
      </wd-button>
      <wd-button size="small" :loading="btnLoading" @click="handleQuery">
        刷新
      </wd-button>
    </view>

    <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="100">
      <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
        <wd-form-item title="品号">
          <wd-input v-model="queryParams.itemCode" clearable />
        </wd-form-item>
        <wd-form-item title="品名">
          <wd-input v-model="queryParams.itemName" clearable />
        </wd-form-item>
        <wd-form-item title="批号">
          <wd-input v-model="queryParams.lotCode" clearable />
        </wd-form-item>
      </view>
      <view class="search-form__actions">
        <wd-button size="small" @click="resetQuery">
          重置
        </wd-button>
        <wd-button size="small" @click="handleQuery">
          查询
        </wd-button>
      </view>
    </wd-form>

    <AppTable :data="dataArray">
      <wd-table-column prop="itemCode" label="品号" align="center" :width="140" fixed />
      <wd-table-column prop="itemName" label="品名" :width="220" fixed />
      <wd-table-column prop="lotCode" label="批号" align="center" :width="140" />
      <wd-table-column prop="factory" label="工厂" align="center" :width="80">
        <template #value="{ row }">
          <text v-if="row.factory === '0'" class="factory-yn">宜侬</text>
          <text v-else-if="row.factory === '1'" class="factory-yc">瀛彩</text>
          <text v-else>-</text>
        </template>
      </wd-table-column>
      <wd-table-column prop="sampleId" label="取样编号" align="center" :width="100" />
      <wd-table-column prop="spec" label="规格" :width="120" />
      <wd-table-column prop="arrivedNums" label="批量" align="center" :width="80" />
      <wd-table-column prop="contentsConclusion" label="内容物" align="center" :width="80">
        <template #value="{ row }">
          <wd-icon
            v-if="conclusionIcon(row.contentsConclusion)"
            :name="conclusionIcon(row.contentsConclusion)!.icon"
            :color="conclusionIcon(row.contentsConclusion)!.color"
            size="18px"
          />
          <text v-else>{{ row.contentsConclusion || '-' }}</text>
        </template>
      </wd-table-column>
      <wd-table-column prop="microbiologicalConclusion" label="微生物" align="center" :width="80">
        <template #value="{ row }">
          <text v-if="row.microbiologicalConclusion === '/'">/</text>
          <wd-icon
            v-else-if="conclusionIcon(row.microbiologicalConclusion)"
            :name="conclusionIcon(row.microbiologicalConclusion)!.icon"
            :color="conclusionIcon(row.microbiologicalConclusion)!.color"
            size="18px"
          />
          <text v-else>{{ row.microbiologicalConclusion || '-' }}</text>
        </template>
      </wd-table-column>
      <wd-table-column prop="conclusion" label="综合" align="center" :width="80">
        <template #value="{ row }">
          <wd-icon
            v-if="conclusionIcon(row.conclusion)"
            :name="conclusionIcon(row.conclusion)!.icon"
            :color="conclusionIcon(row.conclusion)!.color"
            size="18px"
          />
          <text v-else>{{ row.conclusion || '-' }}</text>
        </template>
      </wd-table-column>
      <wd-table-column prop="errorType" label="异常类型" :width="120" />
      <wd-table-column prop="errorDescription" label="异常描述" :width="160" />
      <wd-table-column prop="handlingComments" label="处理方式" :width="120" />
      <wd-table-column prop="handleTime" label="处理完成时间" align="center" :width="120">
        <template #value="{ row }">
          {{ formatHandleTime(row.handleTime) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="docNo" label="到货单号" :width="150" />
      <wd-table-column prop="isSpec" label="关键原料" align="center" :width="80">
        <template #value="{ row }">
          {{ row.isSpec === 1 ? '是' : '否' }}
        </template>
      </wd-table-column>
      <wd-table-column prop="isValuable" label="贵重原料" align="center" :width="80">
        <template #value="{ row }">
          {{ row.isValuable === 1 ? '是' : '否' }}
        </template>
      </wd-table-column>
      <wd-table-column prop="createBy" label="取样员" align="center" :width="100" />
      <wd-table-column prop="createTime" label="取样日期" align="center" :width="160" />
      <AppTableActionsColumn :width="80">
        <template #default="{ row }">
          <view v-if="hasPerms('qc:materialRecord:edit')" @click="toEdit(row)">
            <wd-icon name="edit" color="var(--wot-text-secondary)" />
          </view>
        </template>
      </AppTableActionsColumn>
    </AppTable>

    <wd-pagination
      v-model="queryParams.pageNum"
      :total="total"
      @change="pageChange"
    />
  </view>
</template>

<style scoped lang="scss">
.page-material-record {
  padding: 12px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.factory-yn {
  color: #1ab394;
}

.factory-yc {
  color: #ff99cc;
}
</style>
