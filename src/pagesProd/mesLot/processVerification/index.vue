<script setup lang="ts">
import { onLoad } from '@dcloudio/uni-app'

definePage({
  name: 'mesLotProcessVerification',
  style: {
    navigationBarTitleText: '生产批班次',
  },
})

onLoad(() => {
  uni.redirectTo({ url: '/pagesProd/mesLot/mesLotDayLine/index' })
})
</script>

<template>
  <view />
</template>
