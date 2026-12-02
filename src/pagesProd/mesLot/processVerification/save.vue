<script setup lang="ts">
import { onLoad } from '@dcloudio/uni-app'

definePage({
  name: 'mesLotProcessVerificationSave',
  style: {
    navigationBarTitleText: '生产批班次登记',
  },
})

onLoad((options) => {
  const id = Number(options?.id)
  const url = Number.isFinite(id) && id > 0
    ? `/pagesProd/mesLot/mesLotDayLine/save?id=${id}`
    : '/pagesProd/mesLot/mesLotDayLine/save'
  uni.redirectTo({ url })
})
</script>

<template>
  <view />
</template>
