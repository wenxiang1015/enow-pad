<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { TableData } from '@/types/common/tableData'
import type { MesLot } from '@/types/production/mesLot'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import type { MesLotDayLineJsonType } from '@/utils/mesLotDayLineJson'
import { onLoad, onPullDownRefresh, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import {
  canCancelSubmitMesLotDayLineJson,
  getMesLotDayLineJsonStatus,
  MES_LOT_DAY_LINE_JSON_STATUS,

  parseMesLotDayLineJson,
} from '@/utils/mesLotDayLineJson'
// import { hasMaintainedInspectionArray } from '@/utils/mesLotInspectionArray'

import { openRemoteFile } from '@/utils/openRemoteFile'
import http from '@/utils/request'
import { formatDateParam, getDictOptions, getOptionsLabel } from '@/utils/tools'

interface BcpBasicItem {
  lotCode?: string
  itemCode?: string
}

definePage({
  name: 'mesLotDayLineVerification',
  style: {
    navigationBarTitleText: '生产批班次',
    enablePullDownRefresh: true,
  },
})

const toast = useGlobalToast()
const { isLandscape } = useIsLandscape()

const btnLoading = ref(false)
const showSearch = ref(true)
const showShiftPicker = ref(false)
const showCategoryPicker = ref(false)
const showDatePicker = ref(false)
const total = ref(0)
const dataArray = reactive<MesLotDayLine[]>([])
const mesLotCache = reactive<Record<string, MesLot>>({})
const todayWorkDate = () => dayjs().format('YYYY-MM-DD')
const workDateValue = ref<string | number>(dayjs().startOf('day').valueOf())

const getItemJsonByType = (item: MesLotDayLine, type: MesLotDayLineJsonType) => {
  if (type === 'open')
    return item.openJson
  if (type === 'first')
    return item.firstJson
  return item.closeJson
}
const renderJsonIcon = (value?: string) => {
  const status = getMesLotDayLineJsonStatus(value)
  if (status === MES_LOT_DAY_LINE_JSON_STATUS.PASS)
    return 'pass'
  if (status === MES_LOT_DAY_LINE_JSON_STATUS.REJECT)
    return 'reject'
  if (status === MES_LOT_DAY_LINE_JSON_STATUS.PENDING)
    return 'pending'
  if (value)
    return 'draft'
  return 'empty'
}

const shiftOptions: Options[] = [
  { value: '', label: '全部' },
  { value: '0', label: '白班' },
  { value: '1', label: '晚班' },
]

const MB005_FALLBACK: Options[] = [
  { value: '', label: '全部' },
  { value: '101', label: '成品' },
  { value: '102', label: '裸装品' },
  { value: '103', label: '半成品' },
  { value: '104', label: '包材' },
  { value: '105', label: '原料' },
]

const categoryOptions = computed<Options[]>(() => {
  const list = getDictOptions('PRODUCT_TYPE') as { dictValue: string, dictLabel: string }[] | undefined
  if (!list?.length)
    return MB005_FALLBACK
  return [
    { value: '', label: '全部' },
    ...list.map(item => ({
      value: item.dictValue,
      label: item.dictLabel,
    })),
  ]
})

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  lineNo: '',
  lotNo: '',
  lotCode: '',
  itemCode: '',
  itemName: '',
  mb005: '',
  workDate: todayWorkDate(),
  sailings: '',
  createBy: '',
})

const formatDate = (value?: string) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD') : value
}

const formatShift = (value?: number | string) => {
  const shift = String(value ?? '')
  if (shift === '0')
    return '白班'
  if (shift === '1')
    return '晚班'
  return '-'
}

const formatCategory = (value?: string) => {
  const mb005 = String(value ?? '').trim()
  if (!mb005)
    return '-'
  return getOptionsLabel(categoryOptions.value, mb005) || mb005
}

const copyRowBasicInfo = async (row: MesLotDayLine) => {
  const text = [
    `生产线：${row.lineNo || '-'}`,
    `生产批：${row.lotNo || '-'}`,
    `批号：${row.lotCode || '-'}`,
    `品号：${row.itemCode || '-'}`,
    `品名：${row.itemName || '-'}`,
    `报工日期：${formatDate(row.workDate)}`,
    `班次：${formatShift(row.sailings)}`,
  ].join('\n')
  try {
    await uni.setClipboardData({ data: text })
    toast.success('已复制')
  }
  catch {
    toast.error('复制失败')
  }
}

const formatBcpArrayText = (value?: string) => {
  if (!value)
    return ''
  try {
    const list = JSON.parse(value) as BcpBasicItem[]
    if (!Array.isArray(list) || !list.length)
      return ''
    return list
      .map((item) => {
        const itemCode = item.itemCode || ''
        const lotCode = item.lotCode || ''
        if (itemCode && lotCode)
          return `${itemCode}(${lotCode})`
        return itemCode || lotCode || ''
      })
      .filter(Boolean)
      .join('\n')
  }
  catch {
    return ''
  }
}

const ensureMesLot = async (lotNo?: string): Promise<MesLot | null> => {
  const key = String(lotNo ?? '').trim()
  if (!key)
    return null
  if (mesLotCache[key]?.id)
    return mesLotCache[key]
  try {
    const res = await http.get<ApiResult<MesLot>>(`/production/mesLotActual/getByLotNo/${key}`)
    if (res?.code === 200 && res?.data) {
      mesLotCache[key] = res.data
      return res.data
    }
  }
  catch (err) {
    console.error('[mesLotDayLine] 获取 MES Lot 失败', err)
  }
  return null
}

const requireMesLot = async (item: MesLotDayLine) => {
  const lotNo = String(item.lotNo ?? '').trim()
  if (!lotNo) {
    toast.error('生产批为空')
    return null
  }
  const mesLot = await ensureMesLot(lotNo)
  if (!mesLot?.id) {
    toast.error('未找到生产批信息')
    return null
  }
  return mesLot
}

const navigateToEquipment = async (item: MesLotDayLine) => {
  const mesLot = await requireMesLot(item)
  if (!mesLot)
    return
  uni.navigateTo({
    url: '/pagesProd/mesLot/equipment/index',
    success: (res) => {
      res.eventChannel.emit('init', mesLot.id, item.lineNo)
    },
  })
}

const navigateToMaterial = async (item: MesLotDayLine) => {
  const mesLot = await requireMesLot(item)
  if (!mesLot)
    return
  uni.navigateTo({
    url: '/pagesProd/mesLot/material',
    success: (res) => {
      res.eventChannel.emit('init', mesLot.id)
    },
  })
}

const navigateToSample = async (item: MesLotDayLine) => {
  const dayLineId = item.id
  if (!dayLineId) {
    toast.error('未找到排班信息')
    return
  }
  uni.navigateTo({
    url: '/pagesProd/mesLot/sample',
    success: (res) => {
      res.eventChannel.emit('init', dayLineId)
    },
  })
}

const navigateToLot = (item: MesLotDayLine) => {
  const lotNo = String(item.lotNo ?? '').trim()
  if (!lotNo) {
    toast.error('生产批为空')
    return
  }
  uni.navigateTo({
    url: '/pagesProd/mesLot/lot/index',
    success: (res) => {
      res.eventChannel.emit('init', lotNo)
    },
  })
}

const navigateToJson = async (item: MesLotDayLine, type: MesLotDayLineJsonType) => {
  if (!item.id)
    return
  const dayLineId = item.id
  if (!dayLineId) {
    toast.error('未找到排班信息')
    return
  }
  uni.navigateTo({
    url: '/pagesQc/mesLot/day/df',
    success: (res) => {
      res.eventChannel.emit('init', {
        id: dayLineId,
        type,
        auditFlag: false,
      })
    },
  })
}

const showJsonRejectDetail = async (item: MesLotDayLine, type: MesLotDayLineJsonType) => {
  if (!item.id)
    return
  const json = parseMesLotDayLineJson(getItemJsonByType(item, type))
  if (!json)
    return
  const contentLines = [`驳回原因：${json.rejectReason || '-'}`]
  if (json.auditUser)
    contentLines.push(`审核人：${json.auditUser}`)
  if (json.auditTime)
    contentLines.push(`审核时间：${json.auditTime}`)
  const modalRes = await uni.showModal({
    title: '驳回详情',
    content: contentLines.join('\n'),
    confirmText: '去修改',
    cancelText: '关闭',
  })
  if (modalRes.confirm)
    await navigateToJson(item, type)
}

const getList = async () => {
  btnLoading.value = true
  try {
    const params: Record<string, unknown> = {
      ...queryParams,
      sailings: queryParams.sailings === '' ? undefined : queryParams.sailings,
      mb005: queryParams.mb005 === '' ? undefined : queryParams.mb005,
    }
    const res = await http.get<TableData<MesLotDayLine>>('/production/mesLotDayLine/myTaskList', params)
    dataArray.length = 0
    dataArray.push(...(res?.rows || []))
    total.value = res?.total || 0
  }
  finally {
    btnLoading.value = false
  }
}

const cancelJsonSubmit = async (item: MesLotDayLine, type: MesLotDayLineJsonType) => {
  if (!item.id)
    return
  const jsonValue = getItemJsonByType(item, type)
  if (!canCancelSubmitMesLotDayLineJson(jsonValue))
    return
  const modalRes = await uni.showModal({
    title: '提示',
    content: '确认撤销提交？',
  })
  if (!modalRes.confirm)
    return

  btnLoading.value = true
  try {
    const res = await http.put<ApiResult<unknown>>('/production/mesLotDayLine/cancelSubmitType', {
      id: item.id,
      auditType: type,
    })
    if (res.code === 200) {
      toast.success('撤销成功')
      await getList()
    }
    else {
      toast.error(res.msg || '撤销失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

const navigateToClean = async (item: MesLotDayLine) => {
  const mesLot = await requireMesLot(item)
  if (!mesLot)
    return
  uni.navigateTo({
    url: '/pagesProd/mesLot/df',
    success: (res) => {
      res.eventChannel.emit('init', { id: mesLot.id, type: 'clean' })
    },
  })
}

const requireDayLineId = (item: MesLotDayLine) => {
  if (!item.id) {
    toast.error('未关联线长报工')
    return undefined
  }
  return item.id
}

const navigateToWorkReport = (item: MesLotDayLine) => {
  const lotDayId = requireDayLineId(item)
  if (!lotDayId)
    return
  uni.navigateTo({
    url: `/pagesProd/workReport/index?lotDayId=${lotDayId}`,
    success: (res) => {
      res.eventChannel.emit('init', lotDayId)
    },
  })
}

const navigateToMaterialLog = (item: MesLotDayLine) => {
  const lotDayId = requireDayLineId(item)
  if (!lotDayId)
    return
  uni.navigateTo({
    url: `/pagesProd/mesLot/mesLotDayLine/material?lotDayId=${lotDayId}`,
    success: (res) => {
      res.eventChannel.emit('init', item)
    },
  })
}

const navigateToProductionLog = (item: MesLotDayLine) => {
  const lotNo = String(item.lotNo ?? '').trim()
  if (!lotNo) {
    toast.error('生产批为空')
    return
  }
  uni.navigateTo({
    url: `/pagesProd/mesLot/mesLotDayLine/productionLog?lotNo=${encodeURIComponent(lotNo)}`,
  })
}

/** 成品、裸装品查看作业指导书 */
const isWorkInstructionCategory = (value?: string) => {
  const mb005 = String(value ?? '')
  return mb005 === '101' || mb005 === '102'
}

const navigateToMakeUp = (item: MesLotDayLine) => {
  if (String(item.mb005 ?? '') !== '103')
    return
  const lotDayId = requireDayLineId(item)
  if (!lotDayId)
    return
  uni.navigateTo({
    url: `/pagesProd/mesLot/mesLotDayLine/makeUp?lotDayId=${lotDayId}`,
    success: (res) => {
      res.eventChannel.emit('init', item)
    },
  })
}

interface ScheduleStandardBrief {
  archiveId?: number | string
}

interface InventorySopFileBrief {
  sopFiles?: string
}

const firstSopFileUrl = (raw?: string) => {
  if (!raw)
    return ''
  try {
    const list = JSON.parse(raw)
    if (!Array.isArray(list) || !list.length)
      return ''
    const first = list[0] as { url?: string, fileUrl?: string }
    return String(first?.url || first?.fileUrl || '').trim()
  }
  catch {
    return ''
  }
}

const navigateToWorkInstruction = async (item: MesLotDayLine) => {
  if (!isWorkInstructionCategory(item.mb005))
    return
  const lotNo = String(item.lotNo || '').trim()
  const productNo = String(item.itemCode || item.productNo || '').trim()
  if (!productNo) {
    toast.error('未关联品号，无法查看作业指导书')
    return
  }
  try {
    const standardRes = await http.get<ApiResult<ScheduleStandardBrief>>(
      `/order/scheduleStandard/getByCode/${encodeURIComponent(productNo)}`,
      undefined,
      { skipLoading: true },
    )
    const archiveId = standardRes?.code === 200 ? standardRes.data?.archiveId : undefined
    if (archiveId) {
      const query = [
        lotNo ? `lotNo=${encodeURIComponent(lotNo)}` : '',
        `productNo=${encodeURIComponent(productNo)}`,
      ].filter(Boolean).join('&')
      uni.navigateTo({
        url: `/pagesProd/mesLot/mesLotDayLine/workInstruction?${query}`,
      })
      return
    }

    const fileRes = await http.get<ApiResult<InventorySopFileBrief>>(
      '/plan/inventorySopFile/byMaterialCode',
      { materialCode: productNo },
      { skipLoading: true },
    )
    const fileUrl = fileRes?.code === 200 ? firstSopFileUrl(fileRes.data?.sopFiles) : ''
    if (!fileUrl) {
      toast.error('该品号还没有作业指导书')
      return
    }
    await openRemoteFile(fileUrl)
  }
  catch (error) {
    console.error('[mesLotDayLine] open work instruction failed', error)
    toast.error('作业指导书打开失败')
  }
}

const navigateToHours = (item: MesLotDayLine) => {
  const lotDayId = requireDayLineId(item)
  if (!lotDayId)
    return
  uni.navigateTo({
    url: `/pagesProd/mesLot/mesLotDayLine/hoursOp?lotDayId=${lotDayId}`,
    success: (res) => {
      res.eventChannel.emit('init', item)
    },
  })
}

const navigateToEquipmentException = (item: MesLotDayLine) => {
  const lotDayId = requireDayLineId(item)
  if (!lotDayId)
    return
  uni.navigateTo({
    url: `/pagesProd/equipmentException/list?lotDayId=${lotDayId}`,
    success: (res) => {
      res.eventChannel.emit('init', lotDayId)
    },
  })
}

const navigateToSave = (row: MesLotDayLine) => {
  if (!row.id)
    return
  uni.navigateTo({ url: `/pagesProd/mesLot/mesLotDayLine/save?id=${row.id}` })
}

const navigateToCreate = (row: MesLotDayLine) => {
  const workDate = row.workDate ? dayjs(row.workDate).format('YYYY-MM-DD') : ''
  const query = [
    ['lineNo', row.lineNo],
    ['lotNo', row.lotNo],
    ['workDate', workDate],
    ['sailings', row.sailings],
    ['itemCode', row.itemCode],
    ['itemName', row.itemName],
  ]
    .filter(([, value]) => value !== undefined && value !== null && String(value) !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&')
  uni.navigateTo({
    url: `/pagesProd/mesLot/mesLotDayLine/save?${query}`,
  })
}

const handleDelete = async (row: MesLotDayLine) => {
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
    const res = await http.delete<ApiResult<unknown>>(`/production/mesLotDayLine/${row.id}`)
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

const navigateToInspection = async (item: MesLotDayLine) => {
  const lotDayId = requireDayLineId(item)
  if (!lotDayId)
    return
  // 暂不校验产品检验项目，仅填备注即可；后续若恢复项目巡检再打开
  // const itemCode = String(item.itemCode ?? item.productNo ?? '').trim()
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
    url: `/pagesProd/mesLot/inspection/index?lotDayId=${lotDayId}`,
    success: (res) => {
      res.eventChannel.emit('init', lotDayId)
    },
  })
}

const handleQuery = async () => {
  queryParams.pageNum = 1
  await getList()
}

const resetQuery = async () => {
  const today = todayWorkDate()
  queryParams.lineNo = ''
  queryParams.lotNo = ''
  queryParams.lotCode = ''
  queryParams.itemCode = ''
  queryParams.itemName = ''
  queryParams.mb005 = ''
  queryParams.workDate = ''
  queryParams.sailings = ''
  queryParams.createBy = ''
  workDateValue.value = dayjs(today).startOf('day').valueOf()
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const onWorkDateConfirm = () => {
  queryParams.workDate = formatDateParam(workDateValue.value)
}

const handleRefresh = async () => {
  await getList()
  uni.stopPullDownRefresh()
}

onLoad(async () => {
  uni.$on('refreshMesLotDayLineVerification', handleRefresh)
  uni.$on('refreshMesLotDay', handleRefresh)
  await handleQuery()
})

onUnload(() => {
  uni.$off('refreshMesLotDayLineVerification', handleRefresh)
  uni.$off('refreshMesLotDay', handleRefresh)
})

onPullDownRefresh(handleRefresh)
</script>

<template>
  <wd-select-picker
    v-model="queryParams.sailings"
    v-model:visible="showShiftPicker"
    type="radio"
    :columns="shiftOptions"
  />
  <wd-select-picker
    v-model="queryParams.mb005"
    v-model:visible="showCategoryPicker"
    type="radio"
    :columns="categoryOptions"
  />
  <wd-datetime-picker
    v-model="workDateValue"
    v-model:visible="showDatePicker"
    type="date"
    @confirm="onWorkDateConfirm"
  />

  <view class="show_search_row">
    <wd-button size="small" plain @click="showSearch = !showSearch">
      {{ showSearch ? '收起筛选' : '展开筛选' }}
    </wd-button>
    <view class="show_search_actions">
      <wd-button size="small" :loading="btnLoading" @click="handleQuery">
        刷新
      </wd-button>
    </view>
  </view>

  <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="110">
    <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
      <wd-form-item title="生产线" prop="lineNo">
        <wd-input v-model="queryParams.lineNo" />
      </wd-form-item>
      <wd-form-item title="生产批" prop="lotNo">
        <wd-input v-model="queryParams.lotNo" />
      </wd-form-item>
      <wd-form-item title="批号" prop="lotCode">
        <wd-input v-model="queryParams.lotCode" />
      </wd-form-item>
      <wd-form-item title="品号" prop="itemCode">
        <wd-input v-model="queryParams.itemCode" />
      </wd-form-item>
      <wd-form-item title="品名" prop="itemName">
        <wd-input v-model="queryParams.itemName" />
      </wd-form-item>
      <wd-form-item
        title="品类"
        :value="getOptionsLabel(categoryOptions, queryParams.mb005)"
        is-link
        prop="mb005"
        @click="showCategoryPicker = true"
      />
      <wd-form-item
        title="报工日期"
        :value="queryParams.workDate || ''"
        is-link
        prop="workDate"
        @click="showDatePicker = true"
      />
      <wd-form-item
        title="班次"
        :value="getOptionsLabel(shiftOptions, queryParams.sailings)"
        is-link
        prop="sailings"
        @click="showShiftPicker = true"
      />
      <wd-form-item title="确认人" prop="createBy">
        <wd-input v-model="queryParams.createBy" />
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

  <wd-table :data="dataArray">
    <wd-table-column prop="lineNo" label="生产线" fixed align="center" :width="80">
      <template #value="{ row }">
        <text class="copyable-cell" @click.stop="copyRowBasicInfo(row)">
          {{ row.lineNo || '-' }}
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="lotNo" label="生产批" fixed align="center" :width="150" />
    <wd-table-column prop="lotCode" label="批号" fixed align="center" :width="120" />
    <wd-table-column prop="itemCode" label="品号" fixed align="center" :width="80" />
    <wd-table-column prop="itemName" label="品名" fixed align="center" :width="180" />
    <wd-table-column prop="mb005" label="品类" fixed align="center" :width="90">
      <template #value="{ row }">
        {{ formatCategory(row.mb005) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="workDate" label="报工日期" fixed align="center" :width="110">
      <template #value="{ row }">
        {{ formatDate(row.workDate) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="sailings" label="班次" fixed align="center" :width="60">
      <template #value="{ row }">
        {{ formatShift(row.sailings) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="opNo" label="作业站" align="center" :width="80" />
    <wd-table-column prop="bcpArray" label="半成品物料批" align="center" :width="200">
      <template #value="{ row }">
        <view class="bcp-array-cell">
          <text>{{ formatBcpArrayText(row.bcpArray) || '-' }}</text>
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="netContent" label="净含量" align="center" :width="120" />
    <wd-table-column prop="standardCapacity" label="标准产能" align="center" :width="100" />
    <wd-table-column prop="standardNums" label="标准人数" align="center" :width="100" />
    <wd-table-column prop="personNums" label="实际人数" align="center" :width="100" />
    <wd-table-column prop="sampleNums" label="取样数量" align="center" :width="100" />
    <wd-table-column prop="defectiveNums" label="不良数量" align="center" :width="100" />
    <wd-table-column prop="createBy" label="确认人" align="center" :width="100" />
    <wd-table-column prop="createTime" label="创建时间" align="center" :width="180" />
    <wd-table-column prop="id" label="操作记录" align="center" :width="100">
      <template #value="{ row: item }">
        <view
          class="table-op-btn table-op-btn-line"
          @click="navigateToHours(item)"
        >
          <wd-icon name="menu-unfold" color="#6b5bd4" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="nums" label="数量" align="center" :width="80">
      <template #value="{ row: item }">
        <view
          class="table-op-btn table-op-btn-line"
          @click="navigateToWorkReport(item)"
        >
          <text v-if="item.nums != null && item.nums !== ''">
            {{ item.nums }}
          </text>
          <wd-icon v-else name="menu-unfold" color="#6b5bd4" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="物料" align="center" :width="80">
      <template #value="{ row: item }">
        <view
          class="table-op-btn table-op-btn-line"
          @click="navigateToMaterialLog(item)"
        >
          <wd-icon name="menu-unfold" color="#6b5bd4" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="生产记录表" align="center" :width="110">
      <template #value="{ row: item }">
        <view
          class="table-op-btn table-op-btn-line"
          @click="navigateToProductionLog(item)"
        >
          <wd-icon name="menu-unfold" color="#6b5bd4" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="工艺" align="center" :width="80">
      <template #value="{ row: item }">
        <view
          v-if="String(item.mb005 ?? '') === '103'"
          class="table-op-btn table-op-btn-line"
          @click="navigateToMakeUp(item)"
        >
          <wd-icon name="menu-unfold" color="#6b5bd4" size="20px" />
        </view>
        <view
          v-else-if="isWorkInstructionCategory(item.mb005)"
          class="table-op-btn table-op-btn-line"
          @click="navigateToWorkInstruction(item)"
        >
          <wd-icon name="menu-unfold" color="#6b5bd4" size="20px" />
        </view>
        <text v-else>
          -
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="设备点检" align="center" :width="90">
      <template #value="{ row: item }">
        <view
          class="table-op-btn table-op-btn-inspection"
          @click="navigateToEquipment(item)"
        >
          <wd-icon name="menu-unfold" color="#4b8f86" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="物料点检" align="center" :width="90">
      <template #value="{ row: item }">
        <view
          class="table-op-btn table-op-btn-inspection"
          @click="navigateToMaterial(item)"
        >
          <wd-icon name="menu-unfold" color="#4b8f86" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="巡检" align="center" :width="80">
      <template #value="{ row: item }">
        <view
          class="table-op-btn table-op-btn-line"
          @click="navigateToInspection(item)"
        >
          <wd-icon name="menu-unfold" color="#6b5bd4" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="裸品取样" align="center" :width="100">
      <template #value="{ row: item }">
        <view class="table-op-btn table-op-btn-inspection" @click="navigateToSample(item)">
          <wd-icon name="menu-unfold" color="#4b8f86" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="物料批" align="center" :width="80">
      <template #value="{ row: item }">
        <view class="table-op-btn table-op-btn-inspection" @click="navigateToLot(item)">
          <wd-icon name="menu-unfold" color="#4b8f86" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="openJson" label="开线" align="center" :width="80">
      <template #value="{ row: item }">
        <view class="json-cell-actions">
          <view
            v-if="renderJsonIcon(item.openJson) === 'reject'"
            class="json-reject-icon"
            @click.stop="showJsonRejectDetail(item, 'open')"
          >
            <wd-icon name="close" color="var(--wot-danger-main)" size="24px" />
          </view>
          <template v-else>
            <view v-if="['draft', 'empty'].includes(renderJsonIcon(item.openJson))" @click="navigateToJson(item, 'open')">
              <wd-icon name="edit" color="var(--wot-text-secondary)" />
            </view>
            <view v-if="renderJsonIcon(item.openJson) === 'pass'" @click="navigateToJson(item, 'open')">
              <wd-icon name="check" color="var(--wot-success-main)" />
            </view>
            <wd-button v-if="renderJsonIcon(item.openJson) === 'pending'" size="mini" variant="text" :loading="btnLoading" @click.stop="cancelJsonSubmit(item, 'open')">
              <text class="ali-icon ali-chexiao" />
            </wd-button>
          </template>
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="firstJson" label="首件" align="center" :width="80">
      <template #value="{ row: item }">
        <view class="json-cell-actions">
          <view
            v-if="renderJsonIcon(item.firstJson) === 'reject'"
            class="json-reject-icon"
            @click.stop="showJsonRejectDetail(item, 'first')"
          >
            <wd-icon name="close" color="var(--wot-danger-main)" size="24px" />
          </view>
          <template v-else>
            <view v-if="['draft', 'empty'].includes(renderJsonIcon(item.firstJson))" @click="navigateToJson(item, 'first')">
              <wd-icon name="edit" color="var(--wot-text-secondary)" />
            </view>
            <view v-if="renderJsonIcon(item.firstJson) === 'pass'" @click="navigateToJson(item, 'first')">
              <wd-icon name="check" color="var(--wot-success-main)" />
            </view>
            <wd-button v-if="renderJsonIcon(item.firstJson) === 'pending'" size="mini" variant="text" :loading="btnLoading" @click.stop="cancelJsonSubmit(item, 'first')">
              <text class="ali-icon ali-chexiao" />
            </wd-button>
          </template>
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="closeJson" label="清线" align="center" :width="80">
      <template #value="{ row: item }">
        <view class="json-cell-actions">
          <view
            v-if="renderJsonIcon(item.closeJson) === 'reject'"
            class="json-reject-icon"
            @click.stop="showJsonRejectDetail(item, 'close')"
          >
            <wd-icon name="close" color="var(--wot-danger-main)" size="24px" />
          </view>
          <template v-else>
            <view v-if="['draft', 'empty'].includes(renderJsonIcon(item.closeJson))" @click="navigateToJson(item, 'close')">
              <wd-icon name="edit" color="var(--wot-text-secondary)" />
            </view>
            <view v-if="renderJsonIcon(item.closeJson) === 'pass'" @click="navigateToJson(item, 'close')">
              <wd-icon name="check" color="var(--wot-success-main)" />
            </view>
            <wd-button v-if="renderJsonIcon(item.closeJson) === 'pending'" size="mini" variant="text" :loading="btnLoading" @click.stop="cancelJsonSubmit(item, 'close')">
              <text class="ali-icon ali-chexiao" />
            </wd-button>
          </template>
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="清洁消毒" align="center" :width="90">
      <template #value="{ row: item }">
        <view class="table-op-btn table-op-btn-inspection" @click="navigateToClean(item)">
          <wd-icon name="menu-unfold" color="#4b8f86" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="异常" align="center" :width="80">
      <template #value="{ row: item }">
        <view
          class="table-op-btn table-op-btn-line"
          @click="navigateToEquipmentException(item)"
        >
          <wd-icon name="menu-unfold" color="#6b5bd4" size="20px" />
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="操作" align="center" fixed :width="150">
      <template #value="{ row: item }">
        <view class="table-op-btns">
          <view class="table-op-btn" @click="navigateToCreate(item)">
            <wd-icon name="plus" color="var(--wot-theme-color)" size="20px" />
          </view>
          <view class="table-op-btn" @click="navigateToSave(item)">
            <wd-icon name="edit" color="var(--wot-theme-color)" size="20px" />
          </view>
          <view class="table-op-btn table-op-btn-danger" @click="handleDelete(item)">
            <wd-icon name="delete" color="#f5222d" size="20px" />
          </view>
        </view>
      </template>
    </wd-table-column>
  </wd-table>

  <wd-pagination
    v-model="queryParams.pageNum"
    :total="total"
    @change="pageChange"
  />
</template>

<style lang="scss" scoped>
.show_search_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}

.show_search_actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.table-op-btns {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
}

.table-op-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 56rpx;
  min-height: 56rpx;
  border-radius: 10rpx;
  background: #f5f7fa;
}

.table-op-btn-line {
  background: #f3f0ff;
}

.table-op-btn-inspection {
  background: #edf7f5;
}

.table-op-btn-danger {
  background: #fff1f0;
}

.json-cell-actions {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
}

.json-reject-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.bcp-array-cell {
  white-space: pre-line;
  line-height: 1.6;
  font-size: 24rpx;
  word-break: break-all;
}

.copyable-cell {
  color: var(--wot-theme-color, #4d80f0);
}
</style>
