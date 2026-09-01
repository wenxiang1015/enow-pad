<script setup lang="ts">
import { hasPerms, navTo } from '@/utils/tools'

definePage({
  name: 'pagesRdIndex',
  style: {
    navigationBarTitleText: '研发',
  },
})

const { currentThemeColor } = useManualTheme()
</script>

<template>
  <view class="box-border py-3">
    <view class="mx-3">
      <view class="grid grid-cols-2 gap-3">
        <view
          v-if="hasPerms('rd:stability:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesRd/stability/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-wendingxing text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            配方稳定性
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            进入配方稳定性列表
          </view>
        </view>
        <view
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesRd/testing/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-test text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            测试
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            进入测试模块
          </view>
        </view>
      </view>
    </view>
  </view>
</template>
