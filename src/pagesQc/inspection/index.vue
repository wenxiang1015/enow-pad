<script setup lang="ts">
import { computed } from 'vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { hasPerms, navTo } from '@/utils/tools'

definePage({
  name: 'qcInspectionHub',
  style: {
    navigationBarTitleText: '检验',
  },
})

const toast = useGlobalToast()
const { currentThemeColor } = useManualTheme()

interface InspectionEntry {
  title: string
  desc: string
  perm: string
  path?: string
}

const entries: InspectionEntry[] = [
  {
    title: '原料',
    desc: '进入原料检验记录',
    perm: 'qc:materialRecord:list',
    path: '/pagesQc/inspection/material/index',
  },
  // {
  //   title: '半成品',
  //   desc: '进入半成品检验记录',
  //   perm: 'qc:bcpInspection:list',
  //   path: '/pagesQc/inspection/bcp/index',
  // },
  // {
  //   title: '包材',
  //   desc: '进入包材检验记录',
  //   perm: 'qc:packagingInspectionRecord:list',
  //   path: '/pagesQc/inspection/bc/index',
  // },
  // {
  //   title: '成品',
  //   desc: '进入成品检验记录',
  //   perm: 'qc:finishedInspection:list',
  //   path: '/pagesQc/inspection/cp/index',
  // },
]

const visibleEntries = computed(() => entries.filter(entry => hasPerms(entry.perm)))

const handleClick = (entry: InspectionEntry) => {
  if (entry.path === '/pagesQc/inspection/material/index') {
    navTo(entry.path)
    return
  }
  toast.info('功能开发中')
}
</script>

<template>
  <view class="page-inspection-hub">
    <view class="grid grid-cols-2 gap-3">
      <view
        v-for="entry in visibleEntries"
        :key="entry.title"
        class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
        @click="handleClick(entry)"
      >
        <view
          class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full"
          :style="{ backgroundColor: `${currentThemeColor.primary}1A` }"
        >
          <text class="ali-icon ali-jianyan text-8" :style="{ color: currentThemeColor.primary }" />
        </view>
        <view class="mb-1 text-3.5 font-bold wot-text-text-main">
          {{ entry.title }}
        </view>
        <view class="text-2.5 wot-text-text-auxiliary">
          {{ entry.desc }}
        </view>
      </view>
    </view>
    <view v-if="visibleEntries.length === 0" class="empty-tip wot-text-text-auxiliary">
      暂无检验模块权限
    </view>
  </view>
</template>

<style scoped lang="scss">
.page-inspection-hub {
  padding: 12px;
}

.empty-tip {
  padding: 48px 0;
  text-align: center;
  font-size: 14px;
}
</style>
