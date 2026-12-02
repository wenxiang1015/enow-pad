<script setup lang="ts">
import { useAppUpdate } from '@/composables/useAppUpdate'

const {
  visible,
  force,
  downloading,
  installing,
  progress,
  errorMsg,
  localVersion,
  remoteVersion,
  apkPath,
  checkUpdate,
  closePopup,
  startDownload,
  startInstall,
} = useAppUpdate()

const title = computed(() => (force.value ? '发现重要更新' : '发现新版本'))
const actionText = computed(() => {
  if (installing.value)
    return '正在安装...'
  if (downloading.value)
    return `下载中 ${progress.value}%`
  if (apkPath.value)
    return '立即安装'
  return '立即更新'
})
const canClose = computed(() => !force.value && !downloading.value && !installing.value)
const updateLog = computed(() => String(remoteVersion.value.updateLog || '').trim() || '修复问题并优化体验')

onMounted(() => {
  // #ifdef APP-PLUS
  checkUpdate({ manual: false })
  // #endif
})

function onAction() {
  if (downloading.value || installing.value)
    return
  if (apkPath.value)
    startInstall()
  else
    startDownload()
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
  <wd-popup
    v-model="visible"
    position="center"
    :close-on-click-modal="false"
    custom-class="force-update-popup"
  >
    <view class="force-update">
      <view class="force-update__title">
        {{ title }}
      </view>
      <view class="force-update__version">
        {{ localVersion.versionName }} ({{ localVersion.versionCode }})
        →
        {{ remoteVersion.versionName || '-' }} ({{ remoteVersion.versionCode || '-' }})
      </view>
      <view class="force-update__log">
        {{ updateLog }}
      </view>

      <view v-if="downloading" class="force-update__progress">
        <view class="force-update__progress-track">
          <view class="force-update__progress-bar" :style="{ width: `${progress}%` }" />
        </view>
        <text class="force-update__progress-text">
          {{ progress }}%
        </text>
      </view>

      <view v-if="errorMsg" class="force-update__error">
        {{ errorMsg }}
      </view>

      <view class="force-update__actions">
        <wd-button
          v-if="canClose"
          plain
          block
          custom-class="force-update__btn"
          @click="closePopup"
        >
          稍后再说
        </wd-button>
        <wd-button
          type="primary"
          block
          :loading="downloading || installing"
          custom-class="force-update__btn"
          @click="onAction"
        >
          {{ actionText }}
        </wd-button>
      </view>

      <view v-if="force" class="force-update__tip">
        当前版本过低，更新后才能继续使用
      </view>
    </view>
  </wd-popup>
</template>

<style lang="scss" scoped>
:deep(.force-update-popup) {
  width: 620rpx;
  border-radius: 24rpx;
  overflow: hidden;
}

.force-update {
  padding: 36rpx 32rpx 28rpx;
  box-sizing: border-box;
  background: #fff;
}

.force-update__title {
  font-size: 36rpx;
  font-weight: 600;
  color: var(--wot-text-main, #1a1a1a);
  text-align: center;
}

.force-update__version {
  margin-top: 16rpx;
  font-size: 24rpx;
  color: var(--wot-text-secondary, #666);
  text-align: center;
}

.force-update__log {
  margin-top: 24rpx;
  max-height: 260rpx;
  overflow-y: auto;
  padding: 20rpx;
  border-radius: 12rpx;
  background: var(--wot-filled-content, #f5f7fa);
  font-size: 26rpx;
  line-height: 1.6;
  color: var(--wot-text-main, #333);
  white-space: pre-wrap;
  word-break: break-word;
}

.force-update__progress {
  margin-top: 24rpx;
}

.force-update__progress-track {
  height: 12rpx;
  overflow: hidden;
  border-radius: 999rpx;
  background: #e8edf5;
}

.force-update__progress-bar {
  height: 100%;
  border-radius: 999rpx;
  background: var(--wot-color-theme, #4d80f0);
  transition: width 0.2s ease;
}

.force-update__progress-text {
  display: block;
  margin-top: 8rpx;
  font-size: 22rpx;
  color: #666;
  text-align: center;
}

.force-update__error {
  margin-top: 16rpx;
  font-size: 24rpx;
  color: #e34d59;
  line-height: 1.5;
}

.force-update__actions {
  margin-top: 28rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.force-update__tip {
  margin-top: 16rpx;
  font-size: 22rpx;
  color: #999;
  text-align: center;
}

:deep(.force-update__btn) {
  margin: 0 !important;
}
</style>
