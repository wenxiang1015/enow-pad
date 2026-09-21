<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { EquipmentExceptionRecord } from '@/types/production/equipmentExceptionRecord'
import { onLoad, onPullDownRefresh, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

definePage({
  name: 'equipmentExceptionIndex',
  style: {
    navigationBarTitleText: '设备异常记录',
    enablePullDownRefresh: true,
  },
})

const toast = useGlobalToast()
const btnLoading = ref(false)
const showSearch = ref(false)
const total = ref(0)
const dataArray = ref<EquipmentExceptionRecord[]>([])

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  equipmentNo: '',
  lotNo: '',
  batchNumber: '',
  itemCode: '',
  itemName: '',
  submitter: '',
  abnormalReason: '',
})

const formatDateTime = (value?: string | number) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : String(value)
}

const getList = async () => {
  btnLoading.value = true
  try {
    const res = await http.get<TableData<EquipmentExceptionRecord>>('/sc/equipmentExceptionRecord/list', { ...queryParams })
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
  queryParams.submitter = ''
  queryParams.abnormalReason = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const navigateToSave = (row: EquipmentExceptionRecord) => {
  if (!row?.id)
    return
  uni.navigateTo({
    url: `/pagesProd/equipmentException/save?id=${row.id}`,
    success: (res) => {
      res.eventChannel.emit('init', row.id)
    },
  })
}

const navigateToEvaluate = (row: EquipmentExceptionRecord) => {
  if (!row?.id)
    return
  uni.navigateTo({
    url: `/pagesProd/equipmentException/evaluate?id=${row.id}`,
    success: (res) => {
      res.eventChannel.emit('init', row.id)
    },
  })
}

const handleDelete = async (row: EquipmentExceptionRecord) => {
  if (!row.id)
    return
  const modalRes = await uni.showModal({
    title: '提示',
    content: `是否确认删除设备异常记录编号为"${row.id}"的数据项？`,
  })
  if (!modalRes.confirm)
    return

  btnLoading.value = true
  try {
    const res = await http.delete<ApiResult<unknown>>(`/sc/equipmentExceptionRecord/delete/${row.id}`)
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
  uni.$on('refreshEquipmentException', getList)
  await getList()
})

onUnload(() => {
  uni.$off('refreshEquipmentException', getList)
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

  <wd-form v-if="showSearch" :model="queryParams" :title-width="110">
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
    <wd-form-item title="设备编号">
      <wd-input v-model="queryParams.equipmentNo" placeholder="请输入设备编号" />
    </wd-form-item>
    <wd-form-item title="提报人">
      <wd-input v-model="queryParams.submitter" placeholder="请输入提报人" />
    </wd-form-item>
    <wd-form-item title="异常描述">
      <wd-input v-model="queryParams.abnormalReason" placeholder="请输入异常描述" />
    </wd-form-item>
    <view class="search-actions">
      <wd-button size="small" plain @click="resetQuery">
        重置
      </wd-button>
      <wd-button size="small" @click="handleQuery">
        查询
      </wd-button>
    </view>
  </wd-form>

  <wd-table :data="dataArray">
    <wd-table-column prop="lineNo" label="生产线" fixed align="center" :width="100" />
    <wd-table-column prop="lotNo" label="生产批" fixed align="center" :width="220" />
    <wd-table-column prop="itemCode" label="品号" align="center" :width="120" />
    <wd-table-column prop="itemName" label="品名" align="center" :width="180" />
    <wd-table-column prop="batchNumber" label="批号" align="center" :width="120" />
    <wd-table-column prop="equipmentNo" label="设备编号" align="center" :width="120" />
    <wd-table-column prop="abnormalTime" label="提报时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDateTime(row.abnormalTime) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="abnormalReason" label="异常描述" align="left" :width="200" />
    <wd-table-column prop="submitter" label="提报人" align="center" :width="100" />
    <wd-table-column prop="normalTime" label="设备正常时间" align="center" :width="180">
      <template #value="{ row }">
        {{ formatDateTime(row.normalTime) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="evaluation" label="评价" align="center" :width="100" />
    <wd-table-column prop="remark" label="评语" align="left" :width="160" />
    <wd-table-column prop="id" label="操作" align="center" :width="240">
      <template #value="{ row }">
        <wd-button size="small" @click="navigateToSave(row)">
          修改
        </wd-button>
        <wd-button size="small" @click="navigateToEvaluate(row)">
          评价
        </wd-button>
        <wd-button size="small" custom-class="delete-btn" @click="handleDelete(row)">
          删除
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

.search-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10rpx;
  padding: 0 24rpx 20rpx;
}
</style>
