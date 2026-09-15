<script setup lang="ts">
import type { LotRuleItem } from '@/types/production/lotRuleItem'
import {
  buildLotRuleDescription,
  buildLotRuleExampleText,
  buildLotRuleTextSegments,
  parseLotRuleImgs,
} from '@/utils/production/lotRuleValidate'

const props = withDefaults(defineProps<{
  description?: string | null
  items?: LotRuleItem[]
  example?: string | null
  imgs?: string | null
  invalid?: boolean
  showTitle?: boolean
  showLink?: boolean
  title?: string
}>(), {
  description: '',
  items: () => [],
  example: '',
  imgs: '',
  invalid: false,
  showTitle: false,
  showLink: false,
  title: '批次规则',
})

const emit = defineEmits<{
  click: []
}>()

const ruleText = computed(() => {
  if (props.description)
    return props.description
  if (props.items?.length)
    return buildLotRuleDescription(props.items)
  return ''
})

const segments = computed(() => buildLotRuleTextSegments(ruleText.value, props.items || []))

const exampleText = computed(() => {
  if (props.example)
    return props.example
  if (props.items?.length)
    return buildLotRuleExampleText(props.items)
  return ''
})

const imgList = computed(() => parseLotRuleImgs(props.imgs))

const previewImgs = (index: number) => {
  if (!imgList.value.length)
    return
  uni.previewImage({
    current: index,
    urls: imgList.value,
  })
}

const handleClick = () => {
  emit('click')
}

const handleImgClick = (index: number, event?: Event) => {
  event?.stopPropagation?.()
  previewImgs(index)
}
</script>

<template>
  <view
    class="lot-rule-tip"
    :class="{ 'is-invalid': invalid }"
    @click="handleClick"
  >
    <view v-if="showTitle" class="lot-rule-tip__title">
      {{ title }}
    </view>
    <view v-if="segments.length" class="lot-rule-tip__text">
      <template v-for="(seg, index) in segments" :key="`${seg.text}-${index}`">
        <text v-if="index > 0">
          +
        </text>
        <text :class="{ 'is-special': seg.highlight }">
          {{ seg.text }}
        </text>
      </template>
    </view>
    <view v-if="exampleText" class="lot-rule-tip__example">
      <view>示例：</view>
      {{ exampleText }}
    </view>
    <view v-if="imgList.length" class="lot-rule-tip__imgs">
      <image
        v-for="(url, index) in imgList"
        :key="`${url}-${index}`"
        class="lot-rule-tip__img"
        :src="url"
        mode="aspectFit"
        @click.stop="handleImgClick(index, $event)"
      />
    </view>
    <view v-if="showLink" class="lot-rule-tip__link">
      查看详情 ›
    </view>
  </view>
</template>

<style lang="scss" scoped>
.lot-rule-tip {
  width: 100%;
  padding: 12rpx 16rpx;
  font-size: 24rpx;
  line-height: 1.5;
  color: var(--wot-color-content);
  background-color: var(--wot-color-bg);
  border: 1px solid var(--wot-border-light);
  border-radius: 8rpx;
  box-sizing: border-box;

  &.is-invalid {
    color: var(--wot-danger-main);
    background-color: var(--wot-danger-surface);
    border-color: var(--wot-danger-main);
  }
}

.lot-rule-tip__title {
  margin-bottom: 8rpx;
  font-size: 26rpx;
  font-weight: 600;
}

.lot-rule-tip__text {
  word-break: break-all;

  .is-special {
    color: var(--wot-danger-main);
    font-weight: 600;
  }
}

.lot-rule-tip__example {
  margin-top: 8rpx;
  font-size: 22rpx;
  opacity: 0.85;
  white-space: pre-wrap;
  word-break: break-all;
}

.lot-rule-tip__imgs {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  margin-top: 12rpx;
}

.lot-rule-tip__img {
  width: 100%;
  height: 360rpx;
  display: block;
  border-radius: 8rpx;
  background: var(--wot-color-bg, #f5f5f5);
}

.lot-rule-tip__link {
  margin-top: 12rpx;
  font-size: 22rpx;
  color: var(--wot-color-theme, #1890ff);
}
</style>
