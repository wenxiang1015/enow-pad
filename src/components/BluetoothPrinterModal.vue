<script setup lang="ts">
/**
 * 蓝牙打印机选择弹窗。
 *
 * 蓝牙限制范围：配合 bleTsplPrinter / useBleLabelPrinter，仅用于经典蓝牙 + TSPL 机
 *（得力 / 佳博 / TSC 等）。精臣（Niimbot）不支持 TSPL，勿在此链路选用。
 */
import type { BlePrinterDevice } from '@/plugins/bleTsplPrinter'

withDefaults(
  defineProps<{
    visible: boolean
    devices: BlePrinterDevice[]
    selectedIndex: number
    tip?: string
  }>(),
  {
    tip: '请选择蓝牙标签打印机（TSPL：得力 / 佳博 / TSC；不支持精臣）',
  },
)

const emit = defineEmits<{
  cancel: []
  select: [index: number]
  confirm: []
}>()
</script>

<template>
  <view v-if="visible" class="bluetooth-modal-mask" @click="emit('cancel')">
    <view class="bluetooth-modal-content" @click.stop>
      <view class="bluetooth-modal-header">
        <text class="bluetooth-modal-title">选择蓝牙设备</text>
        <text class="bluetooth-modal-close" @click="emit('cancel')">关闭</text>
      </view>
      <view class="bluetooth-modal-tip">
        {{ tip }}
      </view>
      <scroll-view class="bluetooth-device-list" scroll-y>
        <view
          v-for="(device, index) in devices"
          :key="device.address || device.name"
          class="bluetooth-device-item"
          :class="{ 'bluetooth-device-item-active': selectedIndex === index }"
          @click="emit('select', index)"
        >
          <view class="bluetooth-device-main">
            <text class="bluetooth-device-name">{{ device.name }}</text>
            <text class="bluetooth-device-address">{{ device.address }}</text>
          </view>
          <text v-if="device.rssi !== undefined" class="bluetooth-device-rssi">
            {{ device.rssi }} dBm
          </text>
          <view v-if="selectedIndex === index" class="bluetooth-device-check">
            选中
          </view>
        </view>
        <view v-if="!devices.length" class="bluetooth-device-empty">
          未扫描到任何蓝牙设备
        </view>
      </scroll-view>
      <view class="bluetooth-modal-footer">
        <wd-button plain @click="emit('cancel')">
          取消
        </wd-button>
        <wd-button :disabled="selectedIndex < 0" @click="emit('confirm')">
          确定
        </wd-button>
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
.bluetooth-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.45);
}

.bluetooth-modal-content {
  display: flex;
  flex-direction: column;
  width: 88%;
  max-height: 72vh;
  overflow: hidden;
  border-radius: 20rpx;
  background: #ffffff;
}

.bluetooth-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 28rpx;
  border-bottom: 1rpx solid rgba(15, 118, 110, 0.12);
}

.bluetooth-modal-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #0f172a;
}

.bluetooth-modal-close {
  padding: 8rpx;
  font-size: 26rpx;
  line-height: 1;
  color: #64748b;
}

.bluetooth-modal-tip {
  padding: 16rpx 28rpx 0;
  font-size: 24rpx;
  color: #64748b;
}

.bluetooth-device-list {
  flex: 1;
  min-height: 200rpx;
  max-height: 48vh;
  padding: 16rpx 20rpx;
  box-sizing: border-box;
}

.bluetooth-device-item {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 20rpx 18rpx;
  margin-bottom: 12rpx;
  border-radius: 14rpx;
  background: #f8fafc;
  border: 2rpx solid transparent;
}

.bluetooth-device-item-active {
  background: #edf7f5;
  border-color: #4b8f86;
}

.bluetooth-device-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.bluetooth-device-name {
  font-size: 28rpx;
  font-weight: 600;
  color: #0f172a;
}

.bluetooth-device-address {
  font-size: 22rpx;
  color: #64748b;
}

.bluetooth-device-rssi {
  font-size: 22rpx;
  color: #94a3b8;
}

.bluetooth-device-check {
  min-width: 56rpx;
  height: 36rpx;
  padding: 0 10rpx;
  border-radius: 18rpx;
  background: #4b8f86;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20rpx;
}

.bluetooth-device-empty {
  padding: 48rpx 0;
  text-align: center;
  color: #94a3b8;
  font-size: 26rpx;
}

.bluetooth-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 16rpx;
  padding: 20rpx 28rpx 28rpx;
  border-top: 1rpx solid rgba(15, 118, 110, 0.12);
}
</style>