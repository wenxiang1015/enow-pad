<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { TableData } from '@/types/common/tableData'
import type { MesLot } from '@/types/production/mesLot'
import type { ProductionProcessVerification } from '@/types/production/processVerification'
import type { MesLotDayLineJsonType } from '@/utils/mesLotDayLineJson'
import { onLoad, onPullDownRefresh, onUnload } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  canCancelSubmitMesLotDayLineJson,
  getMesLotDayLineJsonStatus,
  MES_LOT_DAY_LINE_JSON_STATUS,

  parseMesLotDayLineJson,
} from '@/utils/mesLotDayLineJson'
import { hasMaintainedInspectionArray } from '@/utils/mesLotInspectionArray'

import http from '@/utils/request'
import { formatDateParam, getOptionsLabel } from '@/utils/tools'

interface BcpBasicItem {
  lotCode?: string
  itemCode?: string
}

definePage({
  name: 'mesLotProcessVerification',
  style: {
    navigationBarTitleText: '生产过程',
    enablePullDownRefresh: true,
  },
})

const toast = useGlobalToast()

const btnLoading = ref(false)
const showSearch = ref(true)
const showShiftPicker = ref(false)
const showDatePicker = ref(false)
const total = ref(0)
const dataArray = reactive<ProductionProcessVerification[]>([])
const mesLotCache = reactive<Record<string, MesLot>>({})
const attributionDateValue = ref<string | number>('')

const getItemJsonByType = (item: ProductionProcessVerification, type: MesLotDayLineJsonType) => {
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

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  equipmentNo: '',
  lotNo: '',
  batchNumber: '',
  itemCode: '',
  itemName: '',
  attributionDate: '',
  shift: '',
  confirmer: '',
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

const copyRowBasicInfo = async (row: ProductionProcessVerification) => {
  const text = [
    `生产线：${row.equipmentNo || '-'}`,
    `生产批：${row.lotNo || '-'}`,
    `批号：${row.batchNumber || '-'}`,
    `品号：${row.itemCode || '-'}`,
    `品名：${row.itemName || '-'}`,
    `报工日期：${formatDate(row.attributionDate)}`,
    `班次：${formatShift(row.shift)}`,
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
    const res = await http.get<ApiResult<MesLot>>(`/production/mesLot/getByLotNo/${key}`)
    if (res?.code === 200 && res?.data) {
      mesLotCache[key] = res.data
      return res.data
    }
  }
  catch (err) {
    console.error('[processVerification] 获取 MES Lot 失败', err)
  }
  return null
}

const requireMesLot = async (item: ProductionProcessVerification) => {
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

const navigateToEquipment = async (item: ProductionProcessVerification) => {
  const mesLot = await requireMesLot(item)
  if (!mesLot)
    return
  uni.navigateTo({
    url: '/pagesProd/mesLot/equipment/index',
    success: (res) => {
      res.eventChannel.emit('init', mesLot.id, item.equipmentNo)
    },
  })
}

const navigateToMaterial = async (item: ProductionProcessVerification) => {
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

const navigateToSample = async (item: ProductionProcessVerification) => {
  const dayLineId = item.mesLotDayLineId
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

const navigateToLot = (item: ProductionProcessVerification) => {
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

const navigateToJson = async (item: ProductionProcessVerification, type: MesLotDayLineJsonType) => {
  if (!item.id)
    return
  const dayLineId = item.mesLotDayLineId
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

const showJsonRejectDetail = async (item: ProductionProcessVerification, type: MesLotDayLineJsonType) => {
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
      shift: queryParams.shift === '' ? undefined : Number(queryParams.shift),
    }
    const res = await http.get<TableData<ProductionProcessVerification>>('/production/verification/list', params)
    dataArray.length = 0
    dataArray.push(...(res?.rows || []))
    total.value = res?.total || 0
  }
  finally {
    btnLoading.value = false
  }
}

const cancelJsonSubmit = async (item: ProductionProcessVerification, type: MesLotDayLineJsonType) => {
  if (!item.id)
    return
  const jsonValue = getItemJsonByType(item, type)
  if (!canCancelSubmitMesLotDayLineJson(jsonValue))
    return
  if (!item.mesLotDayLineId) {
    toast.error('未找到排班信息')
    return
  }
  const modalRes = await uni.showModal({
    title: '提示',
    content: '确认撤销提交？',
  })
  if (!modalRes.confirm)
    return

  btnLoading.value = true
  try {
    const res = await http.put<ApiResult<unknown>>('/production/mesLotDayLine/cancelSubmitType', {
      id: item.mesLotDayLineId,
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

const navigateToClean = async (item: ProductionProcessVerification) => {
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

const navigateToWorkReport = (item: ProductionProcessVerification) => {
  if (!item.id)
    return
  uni.navigateTo({
    url: `/pagesProd/workReport/index?id=${item.id}`,
    success: (res) => {
      res.eventChannel.emit('init', item)
    },
  })
}

const navigateToEquipmentException = (item: ProductionProcessVerification) => {
  if (!item.id)
    return
  uni.setStorageSync('equipmentExceptionVerificationContext', item)
  uni.navigateTo({
    url: `/pagesProd/equipmentException/list?id=${item.id}`,
    success: (res) => {
      res.eventChannel.emit('init', item)
    },
  })
}

const navigateToSave = (row?: ProductionProcessVerification) => {
  const url = row?.id
    ? `/pagesProd/mesLot/processVerification/save?id=${row.id}`
    : '/pagesProd/mesLot/processVerification/save'
  uni.navigateTo({ url })
}

const handleDelete = async (row: ProductionProcessVerification) => {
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
    const res = await http.delete<ApiResult<unknown>>(`/production/verification/delete/${row.id}`)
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

const navigateToInspection = async (item: ProductionProcessVerification) => {
  if (!item.id)
    return
  const itemCode = String(item.itemCode ?? '').trim()
  if (!itemCode) {
    toast.error('缺少产品代码')
    return
  }
  try {
    const res = await http.get<ApiResult<{ itemArray?: string }>>(`/production/item/code/${encodeURIComponent(itemCode)}`)
    if (res.code !== 200 || !hasMaintainedInspectionArray(res.data?.itemArray)) {
      toast.error('请先维护产品检验项目')
      return
    }
  }
  catch {
    toast.error('检验项目校验失败')
    return
  }
  uni.navigateTo({
    url: `/pagesProd/mesLot/inspection/index?id=${item.id}`,
    success: (res) => {
      res.eventChannel.emit('init', item)
    },
  })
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
  queryParams.attributionDate = ''
  queryParams.shift = ''
  queryParams.confirmer = ''
  attributionDateValue.value = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const onAttributionDateConfirm = () => {
  queryParams.attributionDate = formatDateParam(attributionDateValue.value)
}

const handleRefresh = async () => {
  await getList()
  uni.stopPullDownRefresh()
}

onLoad(async () => {
  uni.$on('refreshProcessVerification', handleRefresh)
  uni.$on('refreshMesLotDay', handleRefresh)
  await handleQuery()
})

onUnload(() => {
  uni.$off('refreshProcessVerification', handleRefresh)
  uni.$off('refreshMesLotDay', handleRefresh)
})

onPullDownRefresh(handleRefresh)
</script>

<template>
  <wd-select-picker
    v-model="queryParams.shift"
    v-model:visible="showShiftPicker"
    type="radio"
    :columns="shiftOptions"
  />
  <wd-datetime-picker
    v-model="attributionDateValue"
    v-model:visible="showDatePicker"
    type="date"
    @confirm="onAttributionDateConfirm"
  />

  <view class="show_search_row">
    <wd-button size="small" plain @click="showSearch = !showSearch">
      {{ showSearch ? '收起筛选' : '展开筛选' }}
    </wd-button>
    <view class="show_search_actions">
      <wd-button size="small" plain @click="navigateToSave()">
        新增
      </wd-button>
      <wd-button size="small" :loading="btnLoading" @click="handleQuery">
        刷新
      </wd-button>
    </view>
  </view>

  <wd-form v-if="showSearch" :model="queryParams" :title-width="110">
    <wd-form-item title="生产线" prop="equipmentNo">
      <wd-input v-model="queryParams.equipmentNo" />
    </wd-form-item>
    <wd-form-item title="生产批" prop="lotNo">
      <wd-input v-model="queryParams.lotNo" />
    </wd-form-item>
    <wd-form-item title="批号" prop="batchNumber">
      <wd-input v-model="queryParams.batchNumber" />
    </wd-form-item>
    <wd-form-item title="品号" prop="itemCode">
      <wd-input v-model="queryParams.itemCode" />
    </wd-form-item>
    <wd-form-item title="品名" prop="itemName">
      <wd-input v-model="queryParams.itemName" />
    </wd-form-item>
    <wd-form-item
      title="报工日期"
      :value="queryParams.attributionDate || ''"
      is-link
      prop="attributionDate"
      @click="showDatePicker = true"
    />
    <wd-form-item
      title="班次"
      :value="getOptionsLabel(shiftOptions, queryParams.shift)"
      is-link
      prop="shift"
      @click="showShiftPicker = true"
    />
    <wd-form-item title="确认人" prop="confirmer">
      <wd-input v-model="queryParams.confirmer" />
    </wd-form-item>
    <view class="filter-actions">
      <view>
        <wd-button size="small" @click="resetQuery">
          重置
        </wd-button>
        <wd-button size="small" @click="handleQuery">
          查询
        </wd-button>
      </view>
    </view>
  </wd-form>

  <wd-table :data="dataArray">
    <wd-table-column prop="equipmentNo" label="生产线" fixed align="center" :width="80">
      <template #value="{ row }">
        <text class="copyable-cell" @click.stop="copyRowBasicInfo(row)">
          {{ row.equipmentNo || '-' }}
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="lotNo" label="生产批" fixed align="center" :width="150" />
    <wd-table-column prop="batchNumber" label="批号" fixed align="center" :width="120" />
    <wd-table-column prop="itemCode" label="品号" fixed align="center" :width="80" />
    <wd-table-column prop="itemName" label="品名" fixed align="center" :width="180" />
    <wd-table-column prop="attributionDate" label="报工日期" fixed align="center" :width="110">
      <template #value="{ row }">
        {{ formatDate(row.attributionDate) }}
      </template>
    </wd-table-column>
    <wd-table-column prop="shift" label="班次" fixed align="center" :width="60">
      <template #value="{ row }">
        {{ formatShift(row.shift) }}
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
    <wd-table-column prop="actualHeadcount" label="实际人数" align="center" :width="100" />
    <wd-table-column prop="cpSampleNums" label="取样数量" align="center" :width="100" />
    <wd-table-column prop="cpDefectiveNums" label="不良数量" align="center" :width="100" />
    <wd-table-column prop="confirmer" label="确认人" align="center" :width="100" />
    <wd-table-column prop="createTime" label="创建时间" align="center" :width="180" />
    <wd-table-column prop="id" label="报工" align="center" :width="80">
      <template #value="{ row: item }">
        <view
          v-if="item.id"
          class="table-op-btn table-op-btn-line"
          @click="navigateToWorkReport(item)"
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
          v-if="item.id"
          class="table-op-btn table-op-btn-line"
          @click="navigateToInspection(item)"
        >
          <wd-icon name="menu-unfold" color="#6b5bd4" size="20px" />
        </view>
        <text v-else>
          -
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="裸品取样" align="center" :width="80">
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
    <wd-table-column prop="openJson" label="开线" align="center" :width="120">
      <template #value="{ row: item }">
        <view v-if="item.id" class="json-cell-actions">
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
        <text v-else>
          -
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="firstJson" label="首件" align="center" :width="120">
      <template #value="{ row: item }">
        <view v-if="item.id" class="json-cell-actions">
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
        <text v-else>
          -
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="closeJson" label="清线" align="center" :width="120">
      <template #value="{ row: item }">
        <view v-if="item.id" class="json-cell-actions">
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
        <text v-else>
          -
        </text>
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
          v-if="item.id"
          class="table-op-btn table-op-btn-line"
          @click="navigateToEquipmentException(item)"
        >
          <wd-icon name="menu-unfold" color="#6b5bd4" size="20px" />
        </view>
        <text v-else>
          -
        </text>
      </template>
    </wd-table-column>
    <wd-table-column prop="id" label="操作" align="center" fixed :width="100">
      <template #value="{ row: item }">
        <view class="table-op-btns">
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

.filter-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20rpx;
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
