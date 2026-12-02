<script setup lang="ts">
import { hasPerms, navTo } from '@/utils/tools'

definePage({
  name: 'pagesProdIndex',
  style: {
    navigationBarTitleText: '生产',
  },
})

const { currentThemeColor } = useManualTheme()

function hexToRgba(hex: string, alpha: number) {
  const raw = hex.replace('#', '')
  const r = Number.parseInt(raw.slice(0, 2), 16)
  const g = Number.parseInt(raw.slice(2, 4), 16)
  const b = Number.parseInt(raw.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

const kanbanEntryStyle = computed(() => {
  const primary = currentThemeColor.value.primary
  return {
    background: `linear-gradient(135deg, ${primary} 0%, ${hexToRgba(primary, 0.8)} 45%, #1d2939 100%)`,
  }
})
</script>

<template>
  <view class="box-border py-3">
    <view class="mx-3">
      <view class="grid grid-cols-3 gap-3">
        <view
          v-if="hasPerms('production:dayLineUser:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/dayLineUser/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-renyuanmingdan text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            每日产线人员
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            维护每日产线人员名单
          </view>
        </view>
        <view
          v-if="hasPerms('sc:verification')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/mesLot/mesLotDayLine/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-shengchanguocheng-shengchanzhihang-weixuan text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            生产过程
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            进入生产过程
          </view>
        </view>
        <view
          v-if="hasPerms('production:mesLot:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/mesLot/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-shengchanpici text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            MES生产批
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            进入生产批次管理
          </view>
        </view>
        <view
          v-if="hasPerms('order:schedule:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/mo/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-gongdan text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            工单
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            查看生产工单列表
          </view>
        </view>
        <view
          v-if="hasPerms('production:weightEquipment:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/weightEquipment/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-chengliangshebeiguanli text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            称量设备
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            管理称量设备与砝码规格
          </view>
        </view>
        <view
          v-if="hasPerms('production:weightLog:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/weightLog/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-yingxiaotuiguang text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            称量校验记录
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            查看与管理称量校准记录
          </view>
        </view>
        <view
          v-if="hasPerms('production:equipmentInspection:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/equipmentInspection/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-shebeidianjian text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            设备点检记录
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            查看全部设备点检记录
          </view>
        </view>
        <view
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/productionInspection/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-zhiliang-xianxing text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            生产巡检记录
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            查看全部生产巡检记录
          </view>
        </view>
        <view
          v-if="hasPerms('production:equipmentExceptionRecord:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/equipmentException/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-shebei-shebeiyichang text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            异常记录
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            查看全部异常记录
          </view>
        </view>
        <view
          v-if="hasPerms('production:equipmentRepairRecord:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/equipmentRepair/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-gongdan text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            设备维修记录
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            扫码提报，完成后拍照登记
          </view>
        </view>
        <view
          v-if="hasPerms('production:equipmentInspection:list')"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="navTo('/pagesProd/equipmentUtilization/index')"
        >
          <view class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full" :style="{ backgroundColor: `${currentThemeColor.primary}1A` }">
            <text class="ali-icon ali-shebeishiyongshuai text-8" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            设备使用率
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            按月度查看设备使用排行
          </view>
        </view>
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
    <view class="mx-3 mt-4">
      <view
        class="kanban-entry overflow-hidden rounded-2 shadow-sm"
        :style="kanbanEntryStyle"
        @click="navTo('/pagesProd/kanban/index')"
      >
        <view class="p-4">
          <view class="mb-3 flex items-start justify-between gap-3">
            <view class="flex items-center gap-3">
              <view class="kanban-entry__icon h-14 w-14 flex shrink-0 items-center justify-center rounded-2">
                <text class="ali-icon ali-shengchankanban text-7 text-white" />
              </view>
              <view>
                <view class="mb-1 text-4 text-white font-bold">
                  生产现场看板
                </view>
                <view class="kanban-entry__desc text-2.5 leading-relaxed">
                  批次确认、生产参数、巡检与异常一屏总览
                </view>
              </view>
            </view>
            <wd-icon name="arrow-right" color="#ffffff" size="18px" />
          </view>
          <view class="flex flex-wrap gap-2">
            <view class="kanban-entry__tag rounded-full px-2.5 py-1 text-2.25">
              物料点检
            </view>
            <view class="kanban-entry__tag rounded-full px-2.5 py-1 text-2.25">
              开线清线
            </view>
            <view class="kanban-entry__tag rounded-full px-2.5 py-1 text-2.25">
              清洁消毒
            </view>
            <view class="kanban-entry__tag rounded-full px-2.5 py-1 text-2.25">
              生产参数
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.kanban-entry__icon {
  background: rgba(255, 255, 255, 0.16);
}

.kanban-entry__desc {
  color: rgba(255, 255, 255, 0.8);
}

.kanban-entry__tag {
  background: rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.95);
}
</style>
