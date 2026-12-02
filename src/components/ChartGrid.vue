<script setup lang="ts">
import type { EChartsCoreOption } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import {
  DataZoomComponent,
  GridComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { provideEcharts } from 'uni-echarts/shared'

provideEcharts(echarts)

echarts.use([
  TitleComponent,
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
  MarkLineComponent,
  LineChart,
  CanvasRenderer,
])

withDefaults(defineProps<{
  optionsList?: EChartsCoreOption[]
  columns?: number
  heightClass?: string
}>(), {
  optionsList: () => [],
  columns: 3,
  heightClass: 'h-280px w-full',
})
</script>

<template>
  <view class="chart-grid" :style="{ '--cols': String(columns) }">
    <view
      v-for="(option, index) in optionsList"
      :key="index"
      class="chart-grid__item"
    >
      <uni-echarts :custom-class="heightClass" :option="option" :autoresize="true" />
    </view>
  </view>
</template>

<style lang="scss" scoped>
.chart-grid {
  display: flex;
  flex-wrap: wrap;
  margin: 0 -8rpx;
}

.chart-grid__item {
  width: calc(100% / var(--cols, 3));
  padding: 8rpx;
  box-sizing: border-box;
}

@media screen and (max-width: 900px) {
  .chart-grid__item {
    width: 50%;
  }
}

@media screen and (max-width: 600px) {
  .chart-grid__item {
    width: 100%;
  }
}
</style>
