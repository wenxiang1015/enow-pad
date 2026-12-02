<script setup lang="ts">
import { hasRole, navTo } from '@/utils/tools'

definePage({
  name: 'home',
  layout: 'tabbar',
  style: {
    navigationStyle: 'custom',
  },
})
</script>

<template>
  <wd-navbar title="首页" safe-area-inset-top />
  <view class="box-border py-3">
    <!-- 申请 / 审核 / 代办 暂不开放
    <view class="mx-3">
      <view class="grid grid-cols-3 gap-3">
        <view class="animated-card card-delay-1 rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]">
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full bg-orange-50 dark:bg-orange-950/40">
            <text class="ali-icon ali-shenqing text-8 text-orange-500" />
          </view>
          <view class="text-3.5 font-bold wot-text-text-main">
            申请
          </view>
        </view>
        <view class="animated-card card-delay-2 rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]">
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full bg-green-50 dark:bg-green-950/40">
            <text class="ali-icon ali-shenhe text-8 text-green-500" />
          </view>
          <view class="text-3.5 font-bold wot-text-text-main">
            审核
          </view>
        </view>
        <view class="animated-card card-delay-3 rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]">
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full bg-blue-50 dark:bg-blue-950/40">
            <text class="ali-icon ali-wodedaiban text-8 text-blue-500" />
          </view>
          <view class="text-3.5 font-bold wot-text-text-main">
            代办
          </view>
        </view>
      </view>
    </view>
    -->

    <view class="mx-3">
      <view class="grid grid-cols-3 gap-3">
        <view
          v-if="hasRole('app:production:prod')"
          class="animated-card card-delay-1 rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full bg-orange-50 dark:bg-orange-950/40">
            <text class="ali-icon ali-shengchan text-8 text-orange-500" />
          </view>
          <view class="text-3.5 font-bold wot-text-text-main">
            生产
          </view>
        </view>
        <view
          v-if="hasRole('app:production:qc')"
          class="animated-card card-delay-2 rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesQc/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full bg-green-50 dark:bg-green-950/40">
            <text class="ali-icon ali-zhiliang-xianxing text-8 text-green-500" />
          </view>
          <view class="text-3.5 font-bold wot-text-text-main">
            质量
          </view>
        </view>
        <view
          v-if="hasRole('app:rd')"
          class="animated-card card-delay-3 rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesRd/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full bg-blue-50 dark:bg-blue-950/40">
            <text class="ali-icon ali-yanfapingtai text-8 text-blue-500" />
          </view>
          <view class="text-3.5 font-bold wot-text-text-main">
            研发
          </view>
        </view>
        <view
          class="animated-card card-delay-4 rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesHr/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full bg-purple-50 dark:bg-purple-950/40">
            <text class="ali-icon ali-renshifuwu text-8 text-purple-500" />
          </view>
          <view class="text-3.5 font-bold wot-text-text-main">
            人事
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.animated-card {
  opacity: 0;
  transform: translateY(24rpx);
  animation: riseUp 0.55s ease-out forwards;
}

.card-delay-1 {
  animation-delay: 0.15s;
}

.card-delay-2 {
  animation-delay: 0.35s;
}

.card-delay-3 {
  animation-delay: 0.55s;
}

.card-delay-4 {
  animation-delay: 0.75s;
}

@keyframes riseUp {
  from {
    opacity: 0;
    transform: translateY(24rpx);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
