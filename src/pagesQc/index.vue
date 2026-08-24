<script setup lang="ts">
import { hasPerms, navTo } from '@/utils/tools'

definePage({
  name: 'pagesQcIndex',
  style: {
    navigationBarTitleText: '质量',
  },
})

const { currentThemeColor } = useManualTheme()

const hasInspectionPerms = computed(() =>
  hasPerms('qc:materialRecord:list')
  // || hasPerms('qc:bcpInspection:list')
  // || hasPerms('qc:packagingInspectionRecord:list')
  // || hasPerms('qc:finishedInspection:list'),
)
</script>

<template>
  <view class="box-border py-3">
    <view class="mx-3">
      <view class="grid grid-cols-2 gap-3">
        <view
          v-if="hasPerms('production:mesLot:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/mesLot/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-shengchanguocheng-shengchanzhihang-weixuan text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            生产过程
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            进入生产批次管理
          </view>
        </view>
        <view
          v-if="hasPerms('production:mesLot:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesQc/mesLot/day/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-xiangmuguanli text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            巡检记录
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            进入品质巡检
          </view>
        </view>
        <view
          v-if="hasPerms('qc:packagingProtection:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/mesLot/packaging/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-fanghu text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            包装防护
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            进入包装防护列表
          </view>
        </view>
        <view
          v-if="hasPerms('qc:arrived:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesQc/arrived/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-quyang text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            到货取样
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            进入到货取样列表
          </view>
        </view>
        <view
          v-if="hasInspectionPerms"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesQc/inspection/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-jianyan text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            检验
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            进入检验记录
          </view>
        </view>
        <view
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesQc/testing/index')"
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
