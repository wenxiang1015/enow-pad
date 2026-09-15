<script setup lang="ts">
import { onUnload } from '@dcloudio/uni-app'
import { onMounted, ref } from 'vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { ensureBluetoothScanReady } from '@/utils/bluetoothScan'
import { forceHideLoading } from '@/utils/request'

definePage({
  name: 'bluetooth',
  style: {
    navigationBarTitleText: '蓝牙打印机',
  },
})

const toast = useGlobalToast()
const deviceData = ref<EnowPrinterDevice[]>([])
const printDevice = ref<EnowPrinterDevice | null>(null)
const pluginMissing = ref(false)
const searching = ref(false)
let searchToken = 0

function normalizeDevices(printers: EnowPrinterDevice[]) {
  const seen = new Set<string>()
  return printers.reduce<EnowPrinterDevice[]>((result, printer) => {
    const name = String(printer?.name || '').trim()
    const address = String(printer?.address || '').trim()
    if (!name || !address || name.includes('未知设备')) {
      return result
    }
    const key = address || name
    if (seen.has(key)) {
      return result
    }
    seen.add(key)
    result.push({
      ...printer,
      name,
      address,
      deviceType: Number(printer.deviceType ?? 0),
    })
    return result
  }, [])
}

async function refreshConnectedDevice() {
  const connected = await uni.$enowPrinter?.isConnected?.().catch(() => false)
  if (connected) {
    printDevice.value = uni.$enowPrinter?.getConnectedDevice?.() || null
  }
  else {
    printDevice.value = null
  }
}

const handleSearchDevice = async () => {
  if (pluginMissing.value) {
    toast.error('当前安装包未集成精臣打印插件 JCSDK-JCApiModule，请使用自定义基座或离线打包 APK')
    return
  }
  if (searching.value) {
    return
  }
  const ready = await ensureBluetoothScanReady()
  if (!ready) {
    return
  }
  const token = ++searchToken
  searching.value = true
  uni.showLoading({ title: '搜索打印机中...' })
  try {
    const printers = await uni.$enowPrinter?.searchBluetoothDevices?.()
    if (token !== searchToken) {
      return
    }
    deviceData.value = normalizeDevices(printers || [])
    await refreshConnectedDevice()
  }
  catch (error) {
    if (token !== searchToken) {
      return
    }
    const message = error instanceof Error ? error.message : '搜索打印机失败'
    toast.error(message)
    deviceData.value = []
  }
  finally {
    if (token === searchToken) {
      searching.value = false
    }
    forceHideLoading()
  }
}

const cancelConnect = async () => {
  try {
    await uni.$enowPrinter?.disconnect?.()
  }
  catch {
    // ignore disconnect errors
  }
  printDevice.value = null
  await handleSearchDevice()
}

const handleConnect = async (item: EnowPrinterDevice) => {
  if (searching.value) {
    return
  }
  uni.showLoading({ title: '正在连接中...' })
  try {
    await uni.$enowPrinter?.connect?.({ ...item })
    printDevice.value = item
    deviceData.value = deviceData.value.filter(val => val.address !== item.address)
    toast.success('打印机连接成功')
  }
  catch (error) {
    const message = error instanceof Error ? error.message : '打印机连接失败，请确认打印机是否开机'
    toast.error(message)
  }
  finally {
    forceHideLoading()
  }
}

onMounted(async () => {
  // #ifdef APP-PLUS
  if (!uni.$enowPrinter?.searchBluetoothDevices) {
    pluginMissing.value = true
    toast.error('未检测到精臣打印插件 JCSDK-JCApiModule')
    return
  }
  if (uni.$enowPrinter.isNativePluginReady?.() === false) {
    pluginMissing.value = true
    toast.error('当前安装包未包含精臣打印插件 JCSDK-JCApiModule')
    return
  }
  await refreshConnectedDevice()
  await handleSearchDevice()
  // #endif

  // #ifndef APP-PLUS
  pluginMissing.value = true
  toast.warning('蓝牙打印仅支持 App 端')
  // #endif
})

onUnload(() => {
  // 搜索/连接过程中返回上一页时，必须清掉全局 loading 遮罩，否则上一页会点不动
  searchToken += 1
  searching.value = false
  forceHideLoading()
})
</script>

<template>
  <view class="bluetooth-page">
    <view v-if="pluginMissing" class="warn-card">
      蓝牙打印需要在 Android App 自定义基座或离线打包 APK 中使用，H5/小程序不支持精臣原生插件。
    </view>

    <view v-if="printDevice" class="connected-card">
      <view class="section-title">
        已连接设备
      </view>
      <view class="device-row">
        <view class="device-info">
          <text class="device-name">
            {{ printDevice.name || '-' }}
          </text>
          <text class="device-address">
            {{ printDevice.address }}
          </text>
        </view>
        <wd-button size="small" plain @click="cancelConnect">
          断开
        </wd-button>
      </view>
    </view>

    <view class="toolbar">
      <text class="hint">
        共搜索到 {{ deviceData.length }} 个蓝牙设备
      </text>
      <wd-button size="small" plain :disabled="pluginMissing || searching" @click="handleSearchDevice">
        {{ searching ? '搜索中...' : '重新搜索' }}
      </wd-button>
    </view>

    <view class="device-list">
      <view
        v-for="(item, index) in deviceData"
        :key="item.address || index"
        class="device-item"
        @click="handleConnect(item)"
      >
        <view class="device-info">
          <text class="device-name">
            {{ item.name }}
          </text>
          <text class="device-address">
            {{ item.address }}
          </text>
        </view>
        <wd-icon name="link" size="18px" />
      </view>
      <view v-if="!deviceData.length && !pluginMissing" class="empty-tip">
        未搜索到可连接设备
      </view>
    </view>

    <view class="tips">
      <view class="tips-title">
        温馨提示
      </view>
      <view>1. 首次使用需将平板与打印机配对</view>
      <view>2. 打印时请保持打印机与蓝牙均处于开启状态</view>
      <view>3. 未搜索到可用机型，可尝试以下方法：</view>
      <view class="tips-sub">
        a. 检查打印机是否打开
      </view>
      <view class="tips-sub">
        b. 关闭蓝牙后重新打开，并确认系统定位服务已开启
      </view>
      <view class="tips-sub">
        c. 在系统设置中允许本应用的蓝牙和定位权限
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
.bluetooth-page {
  min-height: 100vh;
  padding: 16px;
  background: var(--wot-bg-page);
}

.warn-card {
  margin-bottom: 12px;
  padding: 12px;
  border-radius: 12px;
  background: rgba(255, 149, 0, 0.12);
  color: var(--wot-warning-main);
  font-size: 13px;
  line-height: 1.6;
}

.connected-card,
.device-item {
  margin-bottom: 12px;
  padding: 12px;
  border-radius: 12px;
  background: var(--wot-bg-card);
}

.section-title,
.tips-title {
  margin-bottom: 8px;
  font-weight: 600;
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 16px 0 12px;
}

.hint,
.empty-tip {
  color: var(--wot-text-secondary);
  font-size: 13px;
}

.device-row,
.device-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.device-info {
  flex: 1;
  min-width: 0;
}

.device-name {
  display: block;
  font-size: 14px;
}

.device-address {
  display: block;
  margin-top: 4px;
  color: var(--wot-text-secondary);
  font-size: 12px;
}

.tips {
  margin-top: 24px;
  color: var(--wot-text-secondary);
  font-size: 13px;
  line-height: 1.7;
}

.tips-sub {
  padding-left: 16px;
}
</style>
