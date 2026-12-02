import { ref } from 'vue'
import type { BlePrinterDevice } from '@/plugins/bleTsplPrinter'
import {
  connectBlePrinter,
  getBoundBlePrinterDevice,
  getConnectedBlePrinter,
  isBlePrinterConnected,
  printTsplCommand,
  searchBlePrinters,
} from '@/plugins/bleTsplPrinter'
import type { MesLotDayLineLabelData, MesLotDayLineLabelSize } from '@/utils/print/mesLotDayLineLabelTspl'
import {
  buildMesLotDayLineLabelCommand,
  resolveLabelSize,
} from '@/utils/print/mesLotDayLineLabelTspl'

const CANCEL_MESSAGE = '用户取消选择打印机'

/**
 * 生产标签蓝牙打印：搜索/绑定设备，按 100×70 / 100×80 出纸。
 *
 * 蓝牙限制范围：仅经典蓝牙 + TSPL（得力 / 佳博 / TSC 等）。
 * 精臣（Niimbot）不在此能力范围内，请走 niimbotNative / JCSDK。
 */
export function useBleLabelPrinter() {
  const printerStatus = ref(isBlePrinterConnected() ? '已连接' : '未连接')
  const printerName = ref(getConnectedBlePrinter()?.name || getBoundBlePrinterDevice()?.name || '')
  const printerAddress = ref(getConnectedBlePrinter()?.address || getBoundBlePrinterDevice()?.address || '')
  const showBluetoothDeviceModal = ref(false)
  const bluetoothDeviceList = ref<BlePrinterDevice[]>([])
  const bluetoothDeviceSelectedIndex = ref(-1)
  let bluetoothDeviceResolve: ((device: BlePrinterDevice) => void) | null = null
  let bluetoothDeviceReject: ((error: Error) => void) | null = null
  let autoConnectPromise: Promise<boolean> | null = null

  function syncConnectedDevice() {
    const connected = getConnectedBlePrinter()
    if (!connected) {
      printerStatus.value = '未连接'
      return false
    }
    printerStatus.value = '已连接'
    printerAddress.value = connected.address
    printerName.value = connected.name
    return true
  }

  async function connectPrinterByDevice(device: BlePrinterDevice) {
    printerStatus.value = '连接中'
    await connectBlePrinter(device)
    if (!isBlePrinterConnected())
      throw new Error('打印机连接尚未就绪')
    const connected = getConnectedBlePrinter()
    printerAddress.value = connected?.address || device.address
    printerName.value = connected?.name || device.name
    printerStatus.value = '已连接'
  }

  async function tryAutoConnectBoundPrinter() {
    if (autoConnectPromise)
      return autoConnectPromise
    autoConnectPromise = (async () => {
      if (syncConnectedDevice())
        return true
      const saved = getBoundBlePrinterDevice()
      if (!saved?.address)
        return false
      try {
        printerStatus.value = '自动连接中'
        await connectPrinterByDevice(saved)
        return true
      }
      catch {
        printerStatus.value = '未连接'
        return false
      }
    })()
    try {
      return await autoConnectPromise
    }
    finally {
      autoConnectPromise = null
    }
  }

  function resetBluetoothDeviceSelectionState() {
    bluetoothDeviceResolve = null
    bluetoothDeviceReject = null
    bluetoothDeviceList.value = []
    bluetoothDeviceSelectedIndex.value = -1
  }

  function selectBluetoothDevice(printers: BlePrinterDevice[]) {
    return new Promise<BlePrinterDevice>((resolve, reject) => {
      const boundAddress = getBoundBlePrinterDevice()?.address || ''
      bluetoothDeviceList.value = printers
      const boundIndex = printers.findIndex(device => device.address === boundAddress)
      bluetoothDeviceSelectedIndex.value = boundIndex >= 0 ? boundIndex : printers.length === 1 ? 0 : -1
      bluetoothDeviceResolve = resolve
      bluetoothDeviceReject = reject
      showBluetoothDeviceModal.value = true
    })
  }

  function selectBluetoothDeviceItem(index: number) {
    bluetoothDeviceSelectedIndex.value = index
  }

  function confirmBluetoothDeviceSelection() {
    const selected = bluetoothDeviceList.value[bluetoothDeviceSelectedIndex.value]
    if (!selected) {
      uni.showToast({ title: '请选择打印机设备', icon: 'none' })
      return
    }
    showBluetoothDeviceModal.value = false
    bluetoothDeviceResolve?.(selected)
    resetBluetoothDeviceSelectionState()
  }

  function cancelBluetoothDeviceSelection() {
    showBluetoothDeviceModal.value = false
    bluetoothDeviceReject?.(new Error(CANCEL_MESSAGE))
    resetBluetoothDeviceSelectionState()
  }

  async function connectPrinterDevice(options?: { showSuccessToast?: boolean }) {
    const showSuccessToast = options?.showSuccessToast !== false
    printerStatus.value = '连接中'
    uni.showLoading({ title: '搜索打印机...', mask: true })
    try {
      const printers = await searchBlePrinters()
      uni.hideLoading()
      const selected = await selectBluetoothDevice(printers)
      uni.showLoading({ title: '连接打印机...', mask: true })
      await connectPrinterByDevice(selected)
      uni.hideLoading()
      if (showSuccessToast)
        uni.showToast({ title: '打印机连接成功', icon: 'success' })
      return true
    }
    catch (error) {
      uni.hideLoading()
      const message = error instanceof Error ? error.message : '打印机连接失败'
      if (message === CANCEL_MESSAGE) {
        syncConnectedDevice()
        return false
      }
      printerStatus.value = '连接失败'
      uni.showModal({
        title: '连接打印机失败',
        content: message,
        showCancel: false,
      })
      return false
    }
    finally {
      uni.hideLoading()
    }
  }

  async function ensurePrinterConnected() {
    if (syncConnectedDevice())
      return true
    const reconnected = await tryAutoConnectBoundPrinter()
    if (reconnected)
      return true
    return connectPrinterDevice({ showSuccessToast: false })
  }

  async function printMesLotDayLineLabel(data: MesLotDayLineLabelData, size: MesLotDayLineLabelSize) {
    const ready = await ensurePrinterConnected()
    if (!ready)
      return false
    const preset = resolveLabelSize(size)
    const command = buildMesLotDayLineLabelCommand(data, {
      widthMm: preset.widthMm,
      heightMm: preset.heightMm,
      gapMm: 2,
      density: 8,
      speed: 4,
      dotsPerMm: 8,
    })
    uni.showLoading({ title: '正在打印...', mask: true })
    try {
      await printTsplCommand(command, {
        travelMm: preset.heightMm + 2,
        speed: 4,
      })
      uni.showToast({ title: '打印成功', icon: 'success' })
      return true
    }
    finally {
      uni.hideLoading()
    }
  }

  return {
    printerStatus,
    printerName,
    printerAddress,
    showBluetoothDeviceModal,
    bluetoothDeviceList,
    bluetoothDeviceSelectedIndex,
    tryAutoConnectBoundPrinter,
    connectPrinterDevice,
    ensurePrinterConnected,
    printMesLotDayLineLabel,
    selectBluetoothDeviceItem,
    confirmBluetoothDeviceSelection,
    cancelBluetoothDeviceSelection,
  }
}
