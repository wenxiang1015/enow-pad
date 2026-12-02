<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { WeightEquipment } from '@/types/production/weightEquipment'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import http from '@/utils/request'

definePage({
  name: 'weightEquipmentList',
  style: {
    navigationBarTitleText: '称量设备',
  },
})

const toast = useGlobalToast()
const { isLandscape } = useIsLandscape()
const btnLoading = ref(false)
const showSearch = ref(true)
const total = ref(0)
const dataArray = ref<WeightEquipment[]>([])

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  code: '',
})

const getList = async () => {
  btnLoading.value = true
  try {
    const res = await http.get<TableData<WeightEquipment>>('/production/weightEquipment/list', { ...queryParams })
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
  queryParams.code = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const navigateToSave = (row?: WeightEquipment) => {
  if (row?.id) {
    uni.navigateTo({
      url: `/pagesProd/weightEquipment/save?id=${row.id}`,
      success: (res) => {
        res.eventChannel.emit('init', Number(row.id))
      },
    })
    return
  }
  uni.navigateTo({ url: '/pagesProd/weightEquipment/save' })
}

const handleDelete = async (row: WeightEquipment) => {
  if (!row.id)
    return
  const modalRes = await uni.showModal({
    title: '提示',
    content: `是否确认删除称量设备编号为"${row.id}"的数据项？`,
  })
  if (!modalRes.confirm)
    return

  btnLoading.value = true
  try {
    const res = await http.delete<ApiResult<unknown>>(`/production/weightEquipment/${row.id}`)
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

onLoad(async () => {
  uni.$on('refreshWeightEquipment', getList)
  await getList()
})

onUnload(() => {
  uni.$off('refreshWeightEquipment', getList)
})
</script>

<template>
  <view class="show_search_row">
    <wd-button size="small" plain @click="showSearch = !showSearch">
      {{ showSearch ? '收起筛选' : '展开筛选' }}
    </wd-button>
    <view class="toolbar-actions">
      <wd-button size="small" plain @click="navigateToSave()">
        新增
      </wd-button>
      <wd-button size="small" :loading="btnLoading" @click="getList">
        刷新
      </wd-button>
    </view>
  </view>

  <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="110">
    <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
      <wd-form-item title="编号">
        <wd-input v-model="queryParams.code" placeholder="请输入编号" />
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
    <wd-table-column prop="code" label="编号" align="center" :width="120" />
    <wd-table-column prop="upperLimit" label="上限" align="center" :width="90" />
    <wd-table-column prop="lowerLimit" label="下限" align="center" :width="90" />
    <wd-table-column prop="mpe" label="允差" align="center" :width="90" />
    <wd-table-column prop="unit" label="单位" align="center" :width="80" />
    <wd-table-column prop="remark" label="备注" align="left" :width="160" />
    <wd-table-column prop="id" label="操作" align="center" :width="160">
      <template #value="{ row }">
        <wd-button size="small" @click="navigateToSave(row)">
          修改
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

.toolbar-actions {
  display: flex;
  gap: 10rpx;
}
</style>
