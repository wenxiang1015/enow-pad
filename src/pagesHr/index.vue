<script setup lang="ts">
import { navTo } from '@/utils/tools'

definePage({
  name: 'pagesHrIndex',
  style: {
    navigationBarTitleText: '人事',
  },
})

const { currentThemeColor } = useManualTheme()
</script>

<template>
  <view class="box-border py-3">
    <view class="mx-3">
      <view class="grid grid-cols-2 gap-3">
        <view
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesHr/user/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-renyuanmingdan text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            人员信息
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            查看在职员工并维护人脸照片
          </view>
        </view>
      </view>
    </view>
  </view>
</template>
