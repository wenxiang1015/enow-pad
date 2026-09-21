<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { MesLotDayLine } from '@/types/production/mesLotDayLine'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { getCurrentInstance } from 'vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import http from '@/utils/request'

definePage({
  name: 'mesLotSample',
  style: {
    navigationBarTitleText: '裸品取样',
  },
})

const toast = useGlobalToast()
const btnLoading = ref(false)
const dayLineId = ref<number>()
const dayLine = reactive<MesLotDayLine>({})
const bomArray = reactive<any[]>([])
const lpArray = reactive<any[]>([])

const mergeLpArrayFromSaved = (savedList: any[]) => {
  if (!Array.isArray(savedList) || !savedList.length)
    return
  for (const lp of lpArray) {
    const savedLp = savedList.find(
      item => String(item?.md003 ?? '').trim() === String(lp.md003 ?? '').trim(),
    )
    if (!savedLp)
      continue
    lp.sampleNums = savedLp.sampleNums ?? ''
    lp.defectiveNums = savedLp.defectiveNums ?? ''
    if (!Array.isArray(savedLp.array))
      continue
    for (const row of lp.array) {
      const savedRow = savedLp.array.find(
        (item: any) =>
          String(item?.md003 ?? '').trim() === String(row.md003 ?? '').trim()
          && String(item?.lotCode ?? '').trim() === String(row.lotCode ?? '').trim(),
      )
      if (!savedRow)
        continue
      row.sampleNums = savedRow.sampleNums ?? ''
      row.defectiveNums = savedRow.defectiveNums ?? ''
    }
  }
}

const buildLpArray = async (lotNo: string) => {
  const upList: any[] = await http.get('/mes/allMaterialUpGroup', { baselotno: lotNo })
  lpArray.length = 0

  if (bomArray.length === 0 && dayLine.productNo) {
    const bomRes: ApiResult<any[]> = await http.get(`/e10/getBomByErpCode/${dayLine.productNo}`)
    if (bomRes.code === 200 && bomRes.data) {
      bomArray.length = 0
      bomArray.push(...bomRes.data)
    }
  }

  const lpCodeSet = new Set<string>()
  for (const bom of bomArray) {
    if (bom.mb005 === '102')
      lpCodeSet.add(bom.md003)
  }

  for (const lpCode of lpCodeSet) {
    const array: any[] = []
    for (const item of upList) {
      for (const bom of bomArray) {
        if (bom.md003 === item.materialno && bom.md001 === lpCode) {
          const duplicate = array.some(
            row =>
              String(row.md003 ?? '').trim() === String(bom.md003 ?? '').trim()
              && String(row.lotCode ?? '').trim() === String(item.materiallotno ?? '').trim(),
          )
          if (duplicate)
            continue

          array.push({
            md003: bom.md003,
            mb002: bom.mb002,
            md001: bom.md001,
            mb005: bom.mb005,
            md006: bom.md006,
            md007: bom.md007,
            comconsumption: bom.comconsumption,
            lotCode: item.materiallotno,
            sampleNums: '',
            defectiveNums: '',
          })
        }
      }
    }

    lpArray.push({
      md003: lpCode,
      sampleNums: '',
      defectiveNums: '',
      array,
    })
  }

  if (dayLine.lpArray) {
    try {
      mergeLpArrayFromSaved(JSON.parse(dayLine.lpArray))
    }
    catch (err) {
      console.error('[MES Lot] lpArray 解析失败', err)
    }
  }
}

const init = async (id: number) => {
  if (!id) {
    toast.error('缺少排班信息')
    return
  }

  dayLineId.value = id
  btnLoading.value = true
  try {
    const res: ApiResult<MesLotDayLine> = await http.get(`/production/mesLotDayLine/${id}`)
    if (res.code !== 200 || !res.data) {
      toast.error(res.msg || '获取排班信息失败')
      return
    }

    Object.assign(dayLine, res.data)
    const lotNo = String(dayLine.lotNo ?? '').trim()
    if (!lotNo) {
      toast.error('缺少生产批号')
      return
    }

    bomArray.length = 0
    await buildLpArray(lotNo)
  }
  finally {
    btnLoading.value = false
  }
}

const submit = async () => {
  if (!dayLineId.value) {
    toast.error('缺少排班信息')
    return
  }
  if (!lpArray.length) {
    toast.error('暂无裸品数据')
    return
  }

  btnLoading.value = true
  try {
    const lpJson = JSON.stringify(lpArray)
    const res: ApiResult<unknown> = await http.put('/production/mesLotDayLine', {
      id: dayLineId.value,
      lpArray: lpJson,
    })
    if (res.code === 200) {
      dayLine.lpArray = lpJson
      toast.success({
        msg: '提交成功',
        closed() {
          uni.navigateBack({ delta: 1 })
        },
      })
    }
    else {
      toast.error(res.msg || '提交失败')
    }
  }
  catch (err) {
    console.error('[MES Lot] lpArray 保存失败', err)
    toast.error('提交失败')
  }
  finally {
    btnLoading.value = false
  }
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
  <view class="page-wrapper">
    <view v-if="!lpArray.length" class="empty-tip">
      暂无裸品数据
    </view>

    <view v-for="item in lpArray" :key="item.md003" class="lp-card">
      <view class="lp-card__title">
        裸品 {{ item.md003 }}
      </view>

      <view class="summary-grid">
        <view class="summary-item">
          <text class="summary-label">
            取样数量
          </text>
          <wd-input
            v-model="item.sampleNums"
            type="digit"
            placeholder="请输入取样数量"
          />
        </view>
        <view class="summary-item">
          <text class="summary-label">
            不良数量
          </text>
          <wd-input
            v-model="item.defectiveNums"
            type="digit"
            placeholder="请输入不良数量"
          />
        </view>
      </view>

      <wd-table :data="item.array">
        <wd-table-column prop="md003" label="品号" align="center" :width="120" />
        <wd-table-column prop="mb002" label="品名" align="center" :width="240" />
        <wd-table-column prop="lotCode" label="批号" align="center" :width="160" />
        <wd-table-column prop="sampleNums" label="取样数量" align="center" :width="140">
          <template #value="{ row }">
            <wd-input v-model="row.sampleNums" type="digit" placeholder="请输入" />
          </template>
        </wd-table-column>
        <wd-table-column prop="defectiveNums" label="不良数量" align="center" :width="140">
          <template #value="{ row }">
            <wd-input v-model="row.defectiveNums" type="digit" placeholder="请输入" />
          </template>
        </wd-table-column>
      </wd-table>
    </view>

    <view class="bottom-btn">
      <wd-button block :loading="btnLoading" @click="submit">
        提交
      </wd-button>
    </view>
  </view>
</template>

<style scoped lang="scss">
.page-wrapper {
  min-height: 100vh;
  padding: 20rpx 20rpx 160rpx;
  box-sizing: border-box;
}

.empty-tip {
  padding: 80rpx 0;
  text-align: center;
  color: var(--wot-text-secondary, #909399);
  font-size: 28rpx;
}

.lp-card {
  margin-bottom: 32rpx;
  padding: 20rpx;
  border-radius: 12rpx;
  background: var(--wot-fill-color-light, #f5f7fa);
  border: 1rpx solid var(--wot-border-color-lighter, #e4e7ed);
}

.lp-card__title {
  margin-bottom: 20rpx;
  font-size: 30rpx;
  font-weight: 600;
  color: var(--wot-text-primary, #303133);
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20rpx;
  margin-bottom: 20rpx;
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.summary-label {
  font-size: 26rpx;
  color: var(--wot-text-secondary, #606266);
}

.bottom-btn {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
  background: #fff;
  box-shadow: 0 -4rpx 16rpx rgba(31, 45, 61, 0.08);
  z-index: 999;
}
</style>
