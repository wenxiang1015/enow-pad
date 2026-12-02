<script setup lang="ts">
import type { Options } from '@/types/common/options'

export type SearchSelectOption = Options & Record<string, unknown>

const props = withDefaults(defineProps<{
  modelValue?: string | number | null
  visible?: boolean
  title?: string
  placeholder?: string
  /** options from parent */
  options?: SearchSelectOption[]
  /** search fields, default label / value */
  searchKeys?: string[]
  /** max render count */
  renderLimit?: number
  /** empty tip */
  emptyText?: string
  /** large data tip when no keyword */
  searchHint?: string
}>(), {
  modelValue: '',
  visible: false,
  title: '请选择',
  placeholder: '请输入关键词搜索',
  options: () => [],
  searchKeys: () => ['label', 'value'],
  renderLimit: 80,
  emptyText: '暂无可选项',
  searchHint: '数据较多，请输入关键词搜索',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:visible': [value: boolean]
  'confirm': [payload: { value: string, selectedItem: SearchSelectOption }]
  'cancel': []
}>()

const keyword = ref('')

const selectedValue = computed(() => String(props.modelValue ?? '').trim())

const sourceOptions = computed<SearchSelectOption[]>(() => props.options || [])

const displayOptions = computed(() => {
  const source = sourceOptions.value
  const kw = keyword.value.trim().toLowerCase()
  const selected = selectedValue.value
  const limit = Math.max(1, props.renderLimit || 80)
  const keys = props.searchKeys?.length ? props.searchKeys : ['label', 'value']

  let list = source
  if (kw) {
    list = source.filter((item) => {
      return keys.some((key) => {
        const raw = item[key]
        if (raw == null)
          return false
        return String(raw).toLowerCase().includes(kw)
      })
    })
  }
  else if (source.length > limit) {
    list = selected
      ? source.filter(item => String(item.value) === selected)
      : []
  }

  return list.slice(0, limit)
})

const emptyHint = computed(() => {
  if (keyword.value.trim())
    return '无匹配结果'
  if (sourceOptions.value.length > (props.renderLimit || 80))
    return props.searchHint
  return props.emptyText
})

watch(
  () => props.visible,
  (show) => {
    if (!show)
      keyword.value = ''
  },
)

const close = () => {
  emit('update:visible', false)
  emit('cancel')
}

const pick = (opt: SearchSelectOption) => {
  const value = String(opt.value ?? '')
  emit('update:modelValue', value)
  emit('confirm', {
    value,
    selectedItem: opt,
  })
  emit('update:visible', false)
}
</script>

<script lang="ts">
export default {
  options: {
    virtualHost: true,
    addGlobalClass: true,
    styleIsolation: 'shared',
  },
}
</script>

<template>
  <wd-action-sheet
    :model-value="visible"
    :title="title"
    @update:model-value="(val: boolean) => emit('update:visible', val)"
    @close="close"
  >
    <view class="search-select">
      <wd-search
        v-model="keyword"
        :placeholder="placeholder"
        hide-cancel
        placeholder-left
        focus-when-clear
      />
      <scroll-view scroll-y class="search-select__list">
        <view
          v-for="opt in displayOptions"
          :key="String(opt.value)"
          class="search-select__item"
          :class="{ 'is-active': String(opt.value) === selectedValue }"
          @click="pick(opt)"
        >
          <text class="search-select__label">{{ opt.label }}</text>
          <wd-icon
            v-if="String(opt.value) === selectedValue"
            name="check"
            color="var(--wot-color-theme, #1d4ed8)"
            size="20px"
          />
        </view>
        <view v-if="!displayOptions.length" class="search-select__empty">
          {{ emptyHint }}
        </view>
      </scroll-view>
    </view>
  </wd-action-sheet>
</template>

<style lang="scss" scoped>
.search-select {
  padding: 0 0 24rpx;
}

.search-select__list {
  max-height: 56vh;
  min-height: 240rpx;
}

.search-select__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  min-height: 88rpx;
  padding: 16rpx 32rpx;
  border-bottom: 1px solid var(--wot-color-border-light, #ebeef5);
}

.search-select__item.is-active {
  background: var(--wot-color-bg-light, #ecf5ff);
}

.search-select__label {
  flex: 1;
  color: var(--wot-text-color, #303133);
  font-size: 28rpx;
  word-break: break-all;
}

.search-select__empty {
  padding: 64rpx 24rpx;
  text-align: center;
  color: var(--wot-color-secondary, #909399);
  font-size: 26rpx;
}
</style>
