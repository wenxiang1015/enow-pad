<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { TableData } from '@/types/common/tableData'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { ProductionInspection } from '@/types/production/productionInspection'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useAuthStore } from '@/store/authStore'
// import { hasMaintainedInspectionArray } from '@/utils/mesLotInspectionArray'
import { dayLineContextDisplay, resolveDayLineId } from '@/utils/mesLotDayLineContext'
import { resolvePageQueryParam } from '@/utils/pageContext'
import http from '@/utils/request'

definePage({
  name: 'mesLotProductionInspection',
  style: {
    navigationBarTitleText: '生产巡检',
  },
})

const toast = useGlobalToast()
const authStore = useAuthStore()
const btnLoading = ref(false)
const total = ref(0)
const dataArray = ref<ProductionInspection[]>([])
const scExceptionRecoveryUsers = ref<string[]>([])
const processContext = reactive<MesLotDayLine>({})

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  equipmentNo: '',
  lotNo: '',
  lotDayId: undefined as number | undefined,
})

const isExceptionRecoveryUser = computed(() => {
  const nickName = String(authStore.user?.nickName ?? '').trim()
  if (!nickName)
    return false
  return scExceptionRecoveryUsers.value.includes(nickName)
})

const contextDisplay = computed(() => dayLineContextDisplay(processContext))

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

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const applyDayLine = async (item: MesLotDayLine) => {
  if (!item?.id)
    return
  Object.assign(processContext, item)
  queryParams.equipmentNo = String(item.lineNo ?? '').trim()
  queryParams.lotNo = String(item.lotNo ?? '').trim()
  queryParams.lotDayId = item.id
  await handleQuery()
}

const loadDayLineById = async (id: number) => {
  try {
    const res = await http.get<ApiResult<MesLotDayLine>>(`/production/mesLotDayLine/${id}`)
    if (res.code === 200 && res.data)
      await applyDayLine(res.data)
    else
      toast.error(res.msg || '加载线长报工信息失败')
  }
  catch (err) {
    console.error('[productionInspection] load day line failed', err)
    toast.error('加载线长报工信息失败')
  }
}

const applyDayLinePayload = async (payload: MesLotDayLine | number) => {
  const id = resolveDayLineId(payload)
  if (id)
    await loadDayLineById(id)
}

const navigateToSave = async (row?: ProductionInspection) => {
  if (row?.id) {
    uni.navigateTo({
      url: `/pagesProd/mesLot/inspection/save?id=${row.id}`,
      success: (res) => {
        res.eventChannel.emit('init', Number(row.id))
      },
    })
    return
  }
  // 暂不校验产品检验项目，仅填备注即可；后续若恢复项目巡检再打开
  // const itemCode = String(processContext.productNo ?? '').trim()
  // if (!itemCode) {
  //   toast.error('缺少产品代码')
  //   return
  // }
  // try {
  //   const res = await http.get<ApiResult<{ itemArray?: string }>>(`/production/item/code/${encodeURIComponent(itemCode)}`)
  //   if (res.code !== 200 || !hasMaintainedInspectionArray(res.data?.itemArray)) {
  //     toast.error('请先维护产品检验项目')
  //     return
  //   }
  // }
  // catch {
  //   toast.error('检验项目校验失败')
  //   return
  // }
  uni.navigateTo({
    url: `/pagesProd/mesLot/inspection/save?lotDayId=${processContext.id ?? ''}`,
    success: (res) => {
      if (processContext.id)
        res.eventChannel.emit('initItem', { ...processContext })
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

let eventChannel: UniApp.EventChannel | null = null

onLoad((options) => {
  uni.$on('refreshProductionInspection', getList)
  void loadScExceptionRecoveryConfig()

  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', applyDayLinePayload)

  const lotDayId = resolvePageQueryParam(options as Record<string, unknown>, 'lotDayId')
    || resolvePageQueryParam(options as Record<string, unknown>, 'id')
  if (lotDayId)
    void loadDayLineById(lotDayId)
})

onUnload(() => {
  uni.$off('refreshProductionInspection', getList)
  eventChannel?.off('init', applyDayLinePayload)
  eventChannel = null
})
</script>

<template>
  <view class="context-card">
    <view class="context-row">
      <text class="context-label">
        生产线
      </text>
      <text class="context-value">
        {{ contextDisplay.equipmentNo }}
      </text>
    </view>
    <view class="context-row">
      <text class="context-label">
        生产批
      </text>
      <text class="context-value">
        {{ contextDisplay.lotNo }}
      </text>
    </view>
    <view class="context-row">
      <text class="context-label">
        批号
      </text>
      <text class="context-value">
        {{ contextDisplay.batchNumber }}
      </text>
    </view>
    <view class="context-row">
      <text class="context-label">
        品号
      </text>
      <text class="context-value">
        {{ contextDisplay.itemCode }}
      </text>
    </view>
    <view class="context-row">
      <text class="context-label">
        品名
      </text>
      <text class="context-value">
        {{ contextDisplay.itemName }}
      </text>
    </view>
  </view>

  <view class="show_search_row">
    <wd-button
      v-if="!isExceptionRecoveryUser"
      size="small"
      plain
      @click="navigateToSave()"
    >
      新增
    </wd-button>
    <wd-button size="small" :loading="btnLoading" @click="handleQuery">
      刷新
    </wd-button>
  </view>

  <wd-table :data="dataArray">
    <wd-table-column prop="equipmentNo" label="生产线" align="center" :width="100" />
    <wd-table-column prop="lotNo" label="生产批" align="center" :width="220" />
    <wd-table-column prop="batchNumber" label="批号" align="center" :width="120" />
    <wd-table-column prop="createBy" label="巡检人" align="center" :width="100" />
    <wd-table-column prop="createTime" label="巡检时间" align="center" :width="180" />
    <wd-table-column prop="remark" label="备注" align="center" :width="200">
      <template #value="{ row }">
        <text class="remark-text" @click="showRemark(row)">
          {{ remarkDisplay(row) }}
        </text>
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
        <text v-else>
          -
        </text>
      </template>
    </wd-table-column>
  </wd-table>

  <wd-pagination v-model="queryParams.pageNum" :total="total" @change="pageChange" />
</template>

<style lang="scss" scoped>
.context-card {
  margin-bottom: 20rpx;
  padding: 20rpx 24rpx;
  border-radius: 12rpx;
  background: var(--wot-bg-card, #fff);
}

.context-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  line-height: 1.8;
}

.context-label {
  flex-shrink: 0;
  min-width: 120rpx;
  color: var(--wot-text-secondary, #969799);
}

.context-value {
  flex: 1;
  color: var(--wot-text-primary, #323233);
  word-break: break-all;
}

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
