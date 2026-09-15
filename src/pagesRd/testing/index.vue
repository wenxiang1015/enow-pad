<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import { forceHideLoading } from '@/utils/request'
import { navTo } from '@/utils/tools'

definePage({
  name: 'qcTestingHub',
  style: {
    navigationBarTitleText: '测试',
  },
})

const { currentThemeColor } = useManualTheme()

const entries = [
  {
    title: '待办',
    desc: '进行中的测试待办',
    icon: 'ali-test',
    mode: 'todo',
  },
  {
    title: '相容性',
    desc: '进入相容性测试',
    icon: 'ali-ISM-huaxuepinxiangrongxingguanli',
    type: 'xrx',
  },
  {
    title: '涂抹',
    desc: '进入涂抹测试',
    icon: 'ali-tumo',
    type: 'tm',
  },
]

const handleClick = (entry: { mode?: string, type?: string }) => {
  if (entry.mode === 'todo') {
    navTo('/pagesRd/testing/list?mode=todo')
    return
  }
  navTo(`/pagesRd/testing/list?type=${entry.type || ''}`)
}

onShow(() => {
  forceHideLoading()
})
</script>

<template>
  <view class="box-border py-3">
    <view class="mx-3">
      <view class="grid grid-cols-2 gap-3">
        <view
          v-for="entry in entries"
          :key="entry.title"
          class="rounded-2 bg-white p-4 text-center shadow-sm dark:bg-[var(--wot-dark-background2)]"
          @click="handleClick(entry)"
        >
          <view
            class="mx-auto mb-2 h-16 w-16 flex items-center justify-center rounded-full"
            :style="{ backgroundColor: `${currentThemeColor.primary}1A` }"
          >
            <text class="ali-icon text-8" :class="entry.icon" :style="{ color: currentThemeColor.primary }" />
          </view>
          <view class="mb-1 text-3.5 font-bold wot-text-text-main">
            {{ entry.title }}
          </view>
          <view class="text-2.5 wot-text-text-auxiliary">
            {{ entry.desc }}
          </view>
        </view>
      </view>
    </view>
  </view>
</template>
