<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { MesDayLineUser } from '@/types/production/mesDayLineUser'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { delDayLineUser, listDayLineUser } from '@/api/production/dayLineUser'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import { hasPerms } from '@/utils/tools'

definePage({
  name: 'dayLineUserList',
  style: {
    navigationBarTitleText: '每日产线人员名单',
  },
})

const toast = useGlobalToast()
const { isLandscape } = useIsLandscape()
const btnLoading = ref(false)
const showSearch = ref(true)
const showDatePicker = ref(false)
const total = ref(0)
const dataArray = ref<MesDayLineUser[]>([])
const datePickerValue = ref<number>(Date.now())

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  userCode: '',
  workDate: '',
  sailings: '',
})

const formatWorkDate = (value?: string) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD') : String(value)
}

const sailingsOptions = [
  { value: '0', text: '白班' },
  { value: '1', text: '晚班' },
]

const formatSailings = (value?: string) => {
  const opt = sailingsOptions.find(item => item.value === String(value ?? ''))
  return opt?.text || value || '-'
}

const personCount = (row: MesDayLineUser) => {
  if (!row.userJson)
    return 0
  try {
    const raw = typeof row.userJson === 'string' ? JSON.parse(row.userJson) : row.userJson
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      return 0
    return Object.values(raw as Record<string, unknown[]>).reduce((sum, arr) => {
      return sum + (Array.isArray(arr) ? arr.length : 0)
    }, 0)
  }
  catch {
    return 0
  }
}

const getList = async () => {
  btnLoading.value = true
  try {
    const res = await listDayLineUser({ ...queryParams })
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
  queryParams.userCode = ''
  queryParams.workDate = ''
  queryParams.sailings = ''
  await handleQuery()
}

const openDatePicker = () => {
  datePickerValue.value = queryParams.workDate
    ? dayjs(queryParams.workDate).valueOf()
    : Date.now()
  showDatePicker.value = true
}

const onDateConfirm = () => {
  const ms = Number(datePickerValue.value)
  queryParams.workDate = dayjs(Number.isFinite(ms) ? ms : Date.now()).format('YYYY-MM-DD')
}

const clearWorkDate = () => {
  queryParams.workDate = ''
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const navigateToSave = (row?: MesDayLineUser) => {
  if (row?.id) {
    uni.navigateTo({
      url: `/pagesProd/dayLineUser/save?id=${row.id}`,
      success: (res) => {
        res.eventChannel.emit('init', Number(row.id))
      },
    })
    return
  }
  uni.navigateTo({ url: '/pagesProd/dayLineUser/save' })
}

const navigateToHours = (row: MesDayLineUser) => {
  if (!row?.id)
    return
  uni.navigateTo({
    url: `/pagesProd/dayLineUser/hours?id=${row.id}`,
  })
}

const handleDelete = async (row: MesDayLineUser) => {
  if (!row.id)
    return
  const modalRes = await uni.showModal({
    title: '提示',
    content: `是否确认删除编号为"${row.id}"的数据项？`,
  })
  if (!modalRes.confirm)
    return

  btnLoading.value = true
  try {
    const res = await delDayLineUser(row.id) as ApiResult<unknown>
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
  uni.$on('refreshDayLineUser', getList)
  await getList()
})

onUnload(() => {
  uni.$off('refreshDayLineUser', getList)
})
</script>

<template>
  <wd-datetime-picker
    v-model="datePickerValue"
    v-model:visible="showDatePicker"
    type="date"
    @confirm="onDateConfirm"
  />

  <view class="show_search_row">
    <wd-button size="small" plain @click="showSearch = !showSearch">
      {{ showSearch ? '收起筛选' : '展开筛选' }}
    </wd-button>
    <view class="toolbar-actions">
      <wd-button
        v-if="hasPerms('production:dayLineUser:add')"
        size="small"
        plain
        @click="navigateToSave()"
      >
        新增
      </wd-button>
      <wd-button size="small" :loading="btnLoading" @click="getList">
        刷新
      </wd-button>
    </view>
  </view>

  <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="110">
    <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
      <wd-form-item title="线长工号">
        <wd-input v-model="queryParams.userCode" placeholder="请输入线长工号" />
      </wd-form-item>
      <wd-form-item title="日期">
        <view class="date-field">
          <text
            class="date-text"
            :class="queryParams.workDate ? 'has-value' : 'placeholder'"
            @click="openDatePicker"
          >
            {{ queryParams.workDate || '请选择日期' }}
          </text>
          <wd-icon
            v-if="queryParams.workDate"
            name="close-circle-filled"
            size="16px"
            color="var(--wot-color-tip, #c8c9cc)"
            @click="clearWorkDate"
          />
        </view>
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
    <wd-table-column prop="workDate" label="日期" align="center" :width="120">
      <template #value="{ row }">
        {{ formatWorkDate(row.workDate) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="sailings" label="班次" align="center" :width="80">
      <template #value="{ row }">
        {{ formatSailings(row.sailings) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="userCode" label="线长" align="center" :width="120" />
    <wd-table-column prop="userJson" label="人员数" align="center" :width="90">
      <template #value="{ row }">
        {{ personCount(row) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="remark" label="备注" align="left" :width="140" />
    <wd-table-column prop="createBy" label="创建者" align="center" :width="100" />
    <wd-table-column prop="id" label="操作" align="center" :width="240">
      <template #value="{ row }">
        <wd-button
          v-if="hasPerms('production:dayLineUser:edit')"
          size="small"
          @click="navigateToSave(row)"
        >
          修改
        </wd-button>
        <wd-button
          v-if="hasPerms('production:dayLineUser:remove')"
          size="small"
          custom-class="delete-btn"
          @click="handleDelete(row)"
        >
          删除
        </wd-button>
        <wd-button
          size="small"
          plain
          @click="navigateToHours(row)"
        >
          工时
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

.date-field {
  display: flex;
  align-items: center;
  gap: 12rpx;
  width: 100%;
  min-height: 48rpx;
}

.date-text {
  flex: 1;
  font-size: 28rpx;
}

.date-text.has-value {
  color: var(--wot-text-color, #303133);
}

.date-text.placeholder {
  color: var(--wot-color-tip, #c8c9cc);
}
</style>
