<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { ProductionInspection } from '@/types/production/productionInspection'
import { onLoad, onPullDownRefresh, onUnload } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import { useAuthStore } from '@/store/authStore'
import http from '@/utils/request'

definePage({
  name: 'productionInspectionIndex',
  style: {
    navigationBarTitleText: '生产巡检记录',
    enablePullDownRefresh: true,
  },
})

const toast = useGlobalToast()
const { isLandscape } = useIsLandscape()
const authStore = useAuthStore()
const btnLoading = ref(false)
const showSearch = ref(false)
const total = ref(0)
const dataArray = ref<ProductionInspection[]>([])
const scExceptionRecoveryUsers = ref<string[]>([])

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  equipmentNo: '',
  lotNo: '',
  batchNumber: '',
  itemCode: '',
  itemName: '',
  createBy: '',
})

const isExceptionRecoveryUser = computed(() => {
  const nickName = String(authStore.user?.nickName ?? '').trim()
  if (!nickName)
    return false
  return scExceptionRecoveryUsers.value.includes(nickName)
})

const remarkDisplay = (row: ProductionInspection) => {
  const text = String(row?.remark ?? '').trim()
  return text || '-'
}

const showRemark = (row: ProductionInspection) => {
  const full = String(row?.remark ?? '').trim()
  uni.showModal({
    title: '备注',
    content: full || '无备注',
    showCancel: false,
    confirmText: '关闭',
  })
}

const getSelectInfo = async (configKey: string) => {
  try {
    const res = await http.get<ApiResult<string>>('/hr/record/getProcessDefId', {
      configKey,
    })
    if (res?.code === 200 && res?.msg)
      return String(res.msg)
    return ''
  }
  catch (err) {
    console.error('[参数配置] 获取失败', configKey, err)
    return ''
  }
}

const parseCommaOptions = (str: string): string[] => {
  if (!str)
    return []
  const set = new Set<string>()
  String(str)
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .forEach(s => set.add(s))
  return Array.from(set)
}

const loadScExceptionRecoveryConfig = async () => {
  const cfg = await getSelectInfo('sc_exception_recovery')
  scExceptionRecoveryUsers.value = parseCommaOptions(cfg)
}

const getList = async () => {
  btnLoading.value = true
  try {
    const res = await http.get<TableData<ProductionInspection>>('/sc/productionInspection/list', { ...queryParams })
    dataArray.value = res?.rows ?? []
    total.value = res?.total ?? 0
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
  queryParams.equipmentNo = ''
  queryParams.lotNo = ''
  queryParams.batchNumber = ''
  queryParams.itemCode = ''
  queryParams.itemName = ''
  queryParams.createBy = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const navigateToSave = (row: ProductionInspection) => {
  if (!row?.id)
    return
  uni.navigateTo({
    url: `/pagesProd/mesLot/inspection/save?id=${row.id}`,
    success: (res) => {
      res.eventChannel.emit('init', Number(row.id))
    },
  })
}

const handleDelete = async (row: ProductionInspection) => {
  if (!row.id)
    return
  const modalRes = await uni.showModal({
    title: '提示',
    content: `是否确认删除巡检编号为"${row.id}"的数据项？`,
  })
  if (!modalRes.confirm)
    return

  btnLoading.value = true
  try {
    const res = await http.delete<ApiResult<unknown>>(`/sc/productionInspection/delete/${row.id}`)
    if (res.code === 200) {
      toast.success('删除成功')
      await getList()
    }
    else {
      toast.error(res.msg || '删除失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

const handleRefresh = async () => {
  await getList()
  uni.stopPullDownRefresh()
}

onLoad(async () => {
  uni.$on('refreshProductionInspection', getList)
  void loadScExceptionRecoveryConfig()
  await getList()
})

onUnload(() => {
  uni.$off('refreshProductionInspection', getList)
})

onPullDownRefresh(handleRefresh)
</script>

<template>
  <view class="show_search_row">
    <wd-button size="small" plain @click="showSearch = !showSearch">
      {{ showSearch ? '收起筛选' : '展开筛选' }}
    </wd-button>
    <wd-button size="small" :loading="btnLoading" @click="getList">
      刷新
    </wd-button>
  </view>

  <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="110">
    <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
      <wd-form-item title="生产线">
        <wd-input v-model="queryParams.equipmentNo" placeholder="请输入生产线" />
      </wd-form-item>
      <wd-form-item title="生产批">
        <wd-input v-model="queryParams.lotNo" placeholder="请输入生产批" />
      </wd-form-item>
      <wd-form-item title="批号">
        <wd-input v-model="queryParams.batchNumber" placeholder="请输入批号" />
      </wd-form-item>
      <wd-form-item title="品号">
        <wd-input v-model="queryParams.itemCode" placeholder="请输入品号" />
      </wd-form-item>
      <wd-form-item title="品名">
        <wd-input v-model="queryParams.itemName" placeholder="请输入品名" />
      </wd-form-item>
      <wd-form-item title="巡检人">
        <wd-input v-model="queryParams.createBy" placeholder="请输入巡检人" />
      </wd-form-item>
    </view>
    <view class="search-form__actions">
      <wd-button size="small" plain @click="resetQuery">
        重置
      </wd-button>
      <wd-button size="small" @click="handleQuery">
        查询
      </wd-button>
    </view>
  </wd-form>

  <wd-table :data="dataArray">
    <wd-table-column prop="equipmentNo" label="生产线" fixed align="center" :width="100" />
    <wd-table-column prop="lotNo" label="生产批" fixed align="center" :width="220" />
    <wd-table-column prop="batchNumber" label="批号" align="center" :width="120" />
    <wd-table-column prop="itemCode" label="品号" align="center" :width="120" />
    <wd-table-column prop="itemName" label="品名" align="center" :width="200" />
    <wd-table-column prop="createBy" label="巡检人" align="center" :width="100" />
    <wd-table-column prop="createTime" label="巡检时间" align="center" :width="180" />
    <wd-table-column prop="remark" label="备注" align="center" :width="200">
      <template #value="{ row }">
        <text class="remark-text" @click="showRemark(row)">{{ remarkDisplay(row) }}</text>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="操作" align="center" :width="160">
      <template #value="{ row }">
        <template v-if="!isExceptionRecoveryUser">
          <wd-button size="small" @click="navigateToSave(row)">
            修改
          </wd-button>
          <wd-button size="small" custom-class="delete-btn" @click="handleDelete(row)">
            删除
          </wd-button>
        </template>
        <text v-else>-</text>
      </template>
    </wd-table-column>
  </wd-table>

  <wd-pagination v-model="queryParams.pageNum" :total="total" @change="pageChange" />
</template>

<style lang="scss" scoped>
.show_search_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  margin-bottom: 20rpx;
}

.remark-text {
  color: var(--wot-primary-main, #1890ff);
}
</style>
