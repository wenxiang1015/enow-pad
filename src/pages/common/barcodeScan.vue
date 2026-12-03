<script setup lang="ts">
import type { ScanCodeType } from '@/utils/scanCode'
import { onBackPress, onReady, onResize, onUnload } from '@dcloudio/uni-app'
import { getCurrentInstance, ref } from 'vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import {
  barcodeTypeName,
  cancelPendingScan,
  finishPendingScan,
  peekPendingScanType,
  toPlusBarcodeFilters,
} from '@/utils/scanCode'

definePage({
  name: 'barcodeScan',
  style: {
    navigationStyle: 'custom',
    backgroundColor: '#000000',
    disableScroll: true,
    'app-plus': {
      bounce: 'none',
      scrollIndicator: 'none',
    },
  },
})

const BARCODE_ID = 'enowPadBarcode'

const toast = useGlobalToast()
const instance = getCurrentInstance()
const statusBarPx = ref(0)
const safeBottomPx = ref(0)
const flashOn = ref(false)
const capturing = ref(false)

const scanType: ScanCodeType[] = peekPendingScanType()
const filters = ref<number[]>([])

let barcode: PlusBarcodeBarcode | null = null
let settled = false
let openToken = 0
let measureRetry = 0
let reopenTimer: ReturnType<typeof setTimeout> | null = null
let reportedCameraError = false

interface PreviewRect {
  top: number
  left: number
  width: number
  height: number
}

function isCancel(error: unknown) {
  return String((error as { errMsg?: string })?.errMsg || '').includes('cancel')
}

function clearReopenTimer() {
  if (reopenTimer == null)
    return
  clearTimeout(reopenTimer)
  reopenTimer = null
}

function measurePreview() {
  const sys = uni.getSystemInfoSync()
  statusBarPx.value = sys.statusBarHeight || 0
  safeBottomPx.value = sys.safeAreaInsets?.bottom || 0
  return new Promise<PreviewRect>((resolve) => {
    uni.createSelectorQuery()
      .in(instance?.proxy as never)
      .select('.scan-preview')
      .boundingClientRect((result) => {
        const box = (Array.isArray(result) ? result[0] : result) as UniApp.NodeInfo | null
        resolve({
          top: Number(box?.top || 0),
          left: Number(box?.left || 0),
          width: Number(box?.width || sys.windowWidth || 0),
          height: Number(box?.height || 0),
        })
      })
      .exec()
  })
}

function closeBarcodeView() {
  if (typeof plus === 'undefined' || !plus.barcode)
    return
  const current = barcode || plus.barcode.getBarcodeById(BARCODE_ID)
  barcode = null
  if (!current)
    return
  try {
    current.setFlash(false)
  }
  catch {
    // 控件已释放时关闭闪光灯会抛错，忽略即可。
  }
  try {
    current.cancel()
  }
  catch {
    // 摄像头已关闭时忽略。
  }
  try {
    current.close()
  }
  catch {
    // 重复关闭时忽略。
  }
}

function destroyBarcode() {
  openToken += 1
  clearReopenTimer()
  closeBarcodeView()
}

async function openBarcode() {
  if (settled || capturing.value || typeof plus === 'undefined' || !plus.barcode?.create)
    return
  const token = ++openToken
  const box = await measurePreview()
  if (token !== openToken || settled || capturing.value)
    return
  if (box.width < 20 || box.height < 20) {
    if (measureRetry < 5)
      scheduleOpen(120)
    measureRetry += 1
    return
  }
  measureRetry = 0
  closeBarcodeView()
  if (token !== openToken || settled)
    return
  const styles: PlusBarcodeBarcodeStyles & { autoZoom: boolean } = {
    top: `${box.top}px`,
    left: `${box.left}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    position: 'absolute',
    background: '#000000',
    frameColor: '#2979ff',
    scanbarColor: '#2979ff',
    autoZoom: true,
  }
  const created = plus.barcode.create(
    BARCODE_ID,
    filters.value as unknown as Parameters<PlusBarcode['create']>[1],
    styles,
    true,
  )
  if (token !== openToken || settled) {
    try {
      created.close()
    }
    catch {
      // 页面已离开时忽略。
    }
    return
  }
  created.onmarked = (_type, result, file) => {
    const text = String(result || '').trim()
    if (!text)
      return
    succeed(text, barcodeTypeName(_type), String(file || ''))
  }
  created.onerror = () => {
    if (reportedCameraError || settled)
      return
    reportedCameraError = true
    toast.error('摄像头预览异常，可改用拍照识别')
  }
  plus.webview.currentWebview().append(created)
  created.start({
    conserve: false,
    vibrate: true,
    sound: 'default',
  })
  barcode = created
  if (flashOn.value) {
    try {
      created.setFlash(true)
    }
    catch {
      flashOn.value = false
    }
  }
}

function scheduleOpen(delay = 80) {
  clearReopenTimer()
  reopenTimer = setTimeout(() => {
    reopenTimer = null
    void openBarcode()
  }, delay)
}

function succeed(result: string, typeName = '', path = '') {
  if (settled)
    return
  settled = true
  destroyBarcode()
  finishPendingScan(result, typeName, path)
  uni.navigateBack()
}

function cancel() {
  if (settled)
    return
  settled = true
  destroyBarcode()
  cancelPendingScan()
  uni.navigateBack()
}

function toggleFlash() {
  if (!barcode || capturing.value)
    return
  flashOn.value = !flashOn.value
  try {
    barcode.setFlash(flashOn.value)
  }
  catch {
    flashOn.value = false
    toast.error('当前设备无法打开手电筒')
  }
}

function chooseCameraImage() {
  return new Promise<string>((resolve, reject) => {
    uni.chooseImage({
      count: 1,
      sourceType: ['camera'],
      sizeType: ['original'],
      success: (res) => {
        const path = res.tempFilePaths?.[0]
        if (!path)
          reject(new Error('empty'))
        else
          resolve(path)
      },
      fail: error => reject(error),
    })
  })
}

function decodeStill(path: string) {
  return new Promise<{ text: string, type: number }>((resolve, reject) => {
    plus.barcode.scan(
      path,
      (type, result) => {
        const text = String(result || '').trim()
        if (!text)
          reject(new Error('empty'))
        else
          resolve({ text, type })
      },
      () => reject(new Error('decode')),
      filters.value as unknown as Parameters<PlusBarcode['scan']>[3],
      true,
    )
  })
}

function pauseLive() {
  try {
    barcode?.setFlash(false)
    barcode?.cancel()
  }
  catch {
    // 预览已停止时忽略。
  }
}

function resumeLive() {
  if (settled)
    return
  try {
    barcode?.start({
      conserve: false,
      vibrate: true,
      sound: 'default',
    })
    if (flashOn.value)
      barcode?.setFlash(true)
  }
  catch {
    scheduleOpen()
  }
}

async function captureStill() {
  if (settled || capturing.value)
    return
  capturing.value = true
  pauseLive()
  try {
    const path = await chooseCameraImage()
    const decoded = await decodeStill(path)
    succeed(decoded.text, barcodeTypeName(decoded.type), path)
  }
  catch (error: unknown) {
    if (!settled && !isCancel(error))
      toast.error('照片里没有识别到条码，请靠近后重拍')
    resumeLive()
  }
  finally {
    capturing.value = false
  }
}

onReady(() => {
  filters.value = toPlusBarcodeFilters(scanType)
  scheduleOpen(300)
})

onResize(() => {
  if (!capturing.value)
    scheduleOpen()
})

onBackPress(() => {
  if (settled)
    return false
  settled = true
  destroyBarcode()
  cancelPendingScan()
  return false
})

onUnload(() => {
  destroyBarcode()
  if (!settled) {
    settled = true
    cancelPendingScan()
  }
})
</script>

<template>
  <view class="scan-page">
    <view class="scan-top" :style="{ paddingTop: `${statusBarPx}px` }">
      <text class="scan-title">扫码</text>
    </view>
    <view class="scan-preview" />
    <view class="scan-bottom" :style="{ paddingBottom: `${safeBottomPx + 8}px` }">
      <text class="scan-tip">将条码放进框内，平板请靠近一些。预览识别不到时，用拍照识别原图。</text>
      <view class="scan-actions">
        <view class="scan-btn" @click="toggleFlash">
          {{ flashOn ? '关闭手电筒' : '手电筒' }}
        </view>
        <view class="scan-btn scan-btn--primary" @click="captureStill">
          拍照识别
        </view>
        <view class="scan-btn" @click="cancel">
          取消
        </view>
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
.scan-page {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: #000;
  color: #fff;
}

.scan-top {
  box-sizing: content-box;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 48px;
  background: #000;
}

.scan-preview {
  flex: 1;
  min-height: 160px;
}

.scan-title {
  font-size: 18px;
  font-weight: 600;
}

.scan-bottom {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 12px 16px 0;
  background: #000;
}

.scan-tip {
  color: rgba(255, 255, 255, 0.86);
  font-size: 14px;
  line-height: 1.5;
  text-align: center;
}

.scan-actions {
  display: flex;
  gap: 12px;
  margin-top: 12px;
}

.scan-btn {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  height: 44px;
  border-radius: 8px;
  background: #1f2937;
  color: #fff;
  font-size: 15px;
}

.scan-btn--primary {
  background: #2979ff;
}
</style>