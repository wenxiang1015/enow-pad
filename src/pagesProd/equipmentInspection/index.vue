<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { EquipmentInspection } from '@/types/production/equipmentInspection'
import { onLoad, onPullDownRefresh, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import http from '@/utils/request'

definePage({
  name: 'equipmentInspectionIndex',
  style: {
    navigationBarTitleText: '设备点检记录',
    enablePullDownRefresh: true,
  },
})

const toast = useGlobalToast()
const { isLandscape } = useIsLandscape()
const btnLoading = ref(false)
const showSearch = ref(false)
const total = ref(0)
const dataArray = ref<EquipmentInspection[]>([])

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  equipmentNo: '',
  lineNo: '',
  lotNo: '',
  productNo: '',
  productName: '',
})

const formatDateTime = (value?: string) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : value
}

const getList = async () => {
  btnLoading.value = true
  try {
    const res = await http.get<TableData<EquipmentInspection>>('/production/equipmentInspection/list', { ...queryParams })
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
  queryParams.lineNo = ''
  queryParams.lotNo = ''
  queryParams.productNo = ''
  queryParams.productName = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const navigateToItem = async (row: EquipmentInspection) => {
  if (!row.id)
    return
  btnLoading.value = true
  try {
    const res = await http.get<ApiResult<EquipmentInspection>>(`/production/equipmentInspection/${row.id}`)
    if (res.code === 200 && res.data) {
      uni.navigateTo({
        url: '/pagesProd/equipmentInspection/item',
        success: (navRes) => {
          navRes.eventChannel.emit('init', res.data)
        },
      })
      return
    }
    toast.error(res.msg || '加载点检详情失败')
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
  await getList()
})

onUnload(() => {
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
      <wd-form-item title="设备编号">
        <wd-input v-model="queryParams.equipmentNo" placeholder="请输入设备编号" />
      </wd-form-item>
      <wd-form-item title="线号">
        <wd-input v-model="queryParams.lineNo" placeholder="请输入线号" />
      </wd-form-item>
      <wd-form-item title="生产批">
        <wd-input v-model="queryParams.lotNo" placeholder="请输入生产批" />
      </wd-form-item>
      <wd-form-item title="品号">
        <wd-input v-model="queryParams.productNo" placeholder="请输入品号" />
      </wd-form-item>
      <wd-form-item title="品名">
        <wd-input v-model="queryParams.productName" placeholder="请输入品名" />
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
    <wd-table-column prop="lineNo" label="线号" fixed align="center" :width="100" />
    <wd-table-column prop="lotNo" label="生产批" fixed align="center" :width="220" />
    <wd-table-column prop="productNo" label="品号" fixed align="center" :width="120" />
    <wd-table-column prop="productName" label="品名" fixed align="center" :width="240" />
    <wd-table-column prop="equipmentNo" label="设备编号" align="center" :width="120" />
    <wd-table-column prop="equipmentName" label="设备名称" align="center" :width="140" />
    <wd-table-column prop="spec" label="规格" align="center" :width="120" />
    <wd-table-column prop="createBy" label="点检人" align="center" :width="100" />
    <wd-table-column prop="createTime" label="点检时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDateTime(row.createTime) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="remark" label="备注" align="left" :width="160" />
    <wd-table-column prop="id" label="操作" align="center" :width="120">
      <template #value="{ row }">
        <wd-button size="small" @click="navigateToItem(row)">
          点检项目
        </wd-button>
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
</style>