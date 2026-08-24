<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { EquipmentInspectionRow, EquipmentItem } from '@/types/production/equipmentItem'
import type { MesLot } from '@/types/production/mesLot'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

definePage({
  name: 'mesLotEquipment',
  style: {
    navigationBarTitleText: '设备点检',
  },
})

const toast = useGlobalToast()

const btnLoading = ref(false)
const mesLot = reactive<MesLot>({})
const currentLineNo = ref('')
const equipmentArray = reactive<EquipmentInspectionRow[]>([])
const inspectionItems = reactive<EquipmentItem[]>([])
const equipmentList = reactive<any[]>([])
const currentRow = ref<EquipmentInspectionRow>({})
const showEquipmentPicker = ref(false)

const equipmentPickerOptions = computed<Options[]>(() => {
  const isProduction = mesLot.type === 'production'
  return equipmentList.map((item) => {
    const code = isProduction ? item.assetCode : item.equipmentNo
    const name = isProduction ? item.name : item.equipmentName
    return {
      value: code,
      label: `${code}(${name})`,
    }
  })
})

const cloneInspectionItems = (selected = false) => inspectionItems.map(item => ({
  ...item,
  inspectionFlag: selected ? '1' : '0',
}))

const selectEquipment = (row: EquipmentInspectionRow, code: string) => {
  const equipmentNo = String(code ?? '').trim()
  row.equipmentNo = equipmentNo
  if (!equipmentNo) {
    row.equipmentName = ''
    return false
  }

  const found = equipmentList.find((item) => {
    const itemCode = mesLot.type === 'production' ? item.assetCode : item.equipmentNo
    return itemCode === equipmentNo
  })
  if (!found) {
    row.equipmentName = ''
    return false
  }

  row.equipmentName = mesLot.type === 'production' ? found.name : found.equipmentName
  row.itemList = cloneInspectionItems(true)
  return true
}

const equipmentPickerValue = computed({
  get: () => currentRow.value?.equipmentNo ?? '',
  set: (value: string | number) => {
    if (currentRow.value)
      selectEquipment(currentRow.value, String(value ?? ''))
  },
})

const navToItem = (row: EquipmentInspectionRow) => {
  uni.navigateTo({
    url: '/pagesProd/mesLot/equipment/item',
    success: (res) => {
      res.eventChannel.emit('init', row)
    },
  })
}

const openPicker = (row: EquipmentInspectionRow) => {
  currentRow.value = row
  showEquipmentPicker.value = true
}

const init = async (id: number, lineNo?: string) => {
  btnLoading.value = true
  try {
    currentLineNo.value = lineNo ?? ''
    if (inspectionItems.length === 0) {
      const list: any[] = await http.get('/production/equipmentItem/all')
      if (list?.length) {
        inspectionItems.length = 0
        inspectionItems.push(...list.map(i => ({
          itemId: i.id,
          label: i.label,
          inspectionFlag: '0',
        })))
      }
    }

    const res: ApiResult<MesLot> = await http.get(`/production/mesLot/${id}`)
    if (res.code === 200 && res.data) {
      const data = res.data
      Object.assign(mesLot, data)

      if (data.type === 'production') {
        const list: any[] = await http.get('/production/equipment/allBase')
        if (list?.length) {
          equipmentList.length = 0
          equipmentList.push(...list)
        }
      }
      if (data.type === 'makeUp') {
        const list: any[] = await http.get('/sop/makeEquipment/all')
        if (list?.length) {
          equipmentList.length = 0
          equipmentList.push(...list)
        }
      }

      const list: any[] = await http.get('/production/equipmentInspection/all', { lotNo: data.lotNo })
      if (list?.length) {
        equipmentArray.length = 0
        equipmentArray.push(...list)
      }
    }
  }
  finally {
    btnLoading.value = false
  }
}

const submit = async () => {
  btnLoading.value = true
  try {
    const res: ApiResult<any> = await http.put('/production/mesLot', {
      id: mesLot.id,
      lotNo: mesLot.lotNo,
      lineNo: currentLineNo.value,
      productNo: mesLot.productNo,
      productName: mesLot.productName,
      equipmentList: [...equipmentArray],
    })

    if (res.code === 200) {
      toast.success({
        msg: '提交成功',
        closed() {
          uni.navigateBack({ delta: 1 })
          uni.$emit('refreshMesLot')
        },
      })
    }
    else {
      toast.error(res.msg || '提交失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

const addItem = () => {
  equipmentArray.push({
    equipmentNo: '',
    equipmentName: '',
    itemList: cloneInspectionItems(),
  })
}

const scanAddItem = async () => {
  try {
    const res = await uni.scanCode({
      scanType: ['qrCode', 'barCode'],
    })

    const rawCode = (res?.result || '').trim()
    if (!rawCode) {
      toast.error('未识别到设备编号')
      return
    }

    const equipmentNo = rawCode.replace(/\s+/g, '')
    if (!equipmentNo) {
      toast.error('设备编号不能为空')
      return
    }

    const row: EquipmentInspectionRow = {
      equipmentNo: '',
      equipmentName: '',
      itemList: cloneInspectionItems(),
    }
    if (selectEquipment(row, equipmentNo)) {
      equipmentArray.push(row)
      toast.success(`已添加设备：${equipmentNo}`)
    }
    else {
      toast.error('未找到对应设备')
    }
  }
  catch (error: any) {
    if (error?.errMsg?.includes('cancel'))
      return
    toast.error('扫码失败，请重试')
  }
}

const delItem = (index: number) => {
  equipmentArray.splice(index, 1)
}

let eventChannel: UniApp.EventChannel | null = null

onLoad(() => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel = null
})
</script>

<template>
  <wd-select-picker
    v-model="equipmentPickerValue"
    v-model:visible="showEquipmentPicker"
    type="radio"
    filterable
    filter-placeholder="搜索设备"
    :columns="equipmentPickerOptions"
  />

  <view class="toolbar">
    <wd-button @click="addItem">
      <wd-icon name="plus-circle" color="var(--wot-success-main)" />
    </wd-button>
    <wd-button @click="scanAddItem">
      <wd-icon name="scan" color="var(--wot-theme-color)" />
    </wd-button>
  </view>

  <wd-table :data="equipmentArray">
    <wd-table-column prop="equipmentNo" label="删除" align="center" :width="60">
      <template #value="{ index }">
        <wd-icon name="minus-circle" color="var(--wot-error-main)" @click="delItem(index)" />
      </template>
    </wd-table-column>
    <wd-table-column prop="equipmentNo" label="设备编号" align="center" :width="120">
      <template #value="{ row }">
        <view style="cursor: pointer;" @click="openPicker(row)">
          <text v-if="row.equipmentNo">
            {{ row.equipmentNo }}
          </text>
          <text v-else :style="{ color: 'var(--wot-text-secondary)' }">
            请选择
          </text>
        </view>
      </template>
    </wd-table-column>
    <wd-table-column prop="equipmentName" label="设备名称" align="center" :width="120" />
    <wd-table-column prop="createTime" label="点检时间" align="center" :width="200" />
    <wd-table-column prop="itemList" label="点检项目" align="center" :width="200">
      <template #value="{ row }">
        <wd-icon name="list" color="var(--wot-theme-color)" @click="navToItem(row)" />
      </template>
    </wd-table-column>
  </wd-table>

  <view class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submit">
      提交
    </wd-button>
  </view>
</template>

<style scoped lang="scss">
.toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.bottom-btn {
  margin-top: 40rpx;
  padding: 0 24rpx 40rpx;
}
</style>
