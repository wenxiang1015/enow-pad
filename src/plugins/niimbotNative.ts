const PLUGIN_ID = 'JCSDK-JCApiModule'

interface NativeResult {
  code?: number
  msg?: string
  message?: string
  value?: number
}

interface JCNativePlugin {
  initSDK?: () => void
  getBluetoothDevices?: (callback: (devices: EnowPrinterDevice[]) => void) => void
  openPrinterByDevice?: (
    options: { address: string, name: string, deviceType: number },
    callback: (result: NativeResult) => void,
  ) => void
  close?: () => void
  isConnected?: () => NativeResult
  startJob?: (options: Record<string, unknown>, callback: (result: NativeResult) => void) => void
  initDrawingBoard?: (options: Record<string, unknown>) => void
  drawLabelText?: (options: Record<string, unknown>) => void
  drawLabelBarCode?: (options: Record<string, unknown>) => void
  drawLabelQrCode?: (options: Record<string, unknown>) => void
  drawLabelLine?: (options: Record<string, unknown>) => void
  drawLabelGraph?: (options: Record<string, unknown>) => void
  drawLabelImage?: (options: Record<string, unknown>) => void
  generateLabelJson?: () => unknown
  printData?: (
    data: unknown,
    options: Record<string, unknown>,
    callback: (result: NativeResult) => void,
  ) => void
}

let sdkInitialized = false
let connectedDevice: EnowPrinterDevice | null = null

function getNativePlugin(): JCNativePlugin | null {
  // #ifdef APP-PLUS
  return uni.requireNativePlugin(PLUGIN_ID) as JCNativePlugin
  // #endif
  return null
}

function ensurePlugin(method: keyof JCNativePlugin) {
  const plugin = getNativePlugin()
  if (!plugin) {
    throw new Error('当前调试基座未包含精臣打印插件，请使用包含 JCSDK-JCApiModule 的自定义基座运行')
  }
  if (typeof plugin[method] !== 'function') {
    throw new Error(`精臣打印插件缺少方法：${String(method)}`)
  }
  return plugin
}

async function openBluetoothAdapter() {
  await new Promise<void>((resolve, reject) => {
    uni.openBluetoothAdapter({
      success: () => resolve(),
      fail: () => reject(new Error('打开蓝牙失败，请确认蓝牙已开启')),
    })
  })
}

function invokeCallback<T>(
  executor: (resolve: (value: T) => void, reject: (reason?: unknown) => void) => void,
) {
  return new Promise<T>((resolve, reject) => {
    executor(resolve, reject)
  })
}

async function ensureSdkReady() {
  if (sdkInitialized) {
    return
  }
  const plugin = ensurePlugin('initSDK')
  plugin.initSDK?.()
  sdkInitialized = true
}

export function createNiimbotPrinterBridge(): EnowPrinterPlugin {
  return {
    isNativePluginReady() {
      return !!getNativePlugin()?.getBluetoothDevices
    },

    getNativePluginName() {
      return PLUGIN_ID
    },

    async searchBluetoothDevices() {
      await ensureSdkReady()
      await openBluetoothAdapter()
      const plugin = ensurePlugin('getBluetoothDevices')
      return invokeCallback<EnowPrinterDevice[]>((resolve) => {
        plugin.getBluetoothDevices?.((devices) => {
          resolve(Array.isArray(devices) ? devices : [])
        })
      })
    },

    async connect(options) {
      await ensureSdkReady()
      const device: EnowPrinterDevice = {
        name: String(options?.name || '').trim(),
        address: String(options?.address || '').trim(),
        rssi: options?.rssi,
        deviceType: Number(options?.deviceType ?? 0),
      }
      if (!device.address) {
        throw new Error('请先选择要连接的打印机')
      }
      const plugin = ensurePlugin('openPrinterByDevice')
      await invokeCallback<void>((resolve, reject) => {
        plugin.openPrinterByDevice?.({
          address: device.address,
          name: device.name,
          deviceType: device.deviceType ?? 0,
        }, (result) => {
          if (Number(result?.code) === 0) {
            resolve()
            return
          }
          reject(new Error(result?.msg || result?.message || '打印机连接失败'))
        })
      })
      connectedDevice = device
    },

    async disconnect() {
      await ensureSdkReady()
      ensurePlugin('close').close?.()
      connectedDevice = null
    },

    async isConnected() {
      await ensureSdkReady()
      const plugin = ensurePlugin('isConnected')
      const result = plugin.isConnected?.()
      return Number(result?.value ?? 0) !== 0
    },

    getConnectedDevice() {
      return connectedDevice
    },

    async print(template, data, options = {}) {
      await ensureSdkReady()
      console.warn('JCSDK 未提供通用 print 接口', template, data, options)
    },

    async startJob(options = {}) {
      await ensureSdkReady()
      const plugin = ensurePlugin('startJob')
      await invokeCallback<void>((resolve, reject) => {
        plugin.startJob?.(options, (result) => {
          if (Number(result?.code) === 0) {
            resolve()
            return
          }
          reject(new Error(result?.msg || result?.message || '设置打印任务失败'))
        })
      })
    },

    async initDrawingBoard(options) {
      await ensureSdkReady()
      ensurePlugin('initDrawingBoard').initDrawingBoard?.(options)
    },

    async drawLabelText(options) {
      await ensureSdkReady()
      ensurePlugin('drawLabelText').drawLabelText?.(options)
    },

    async drawLabelBarCode(options) {
      await ensureSdkReady()
      ensurePlugin('drawLabelBarCode').drawLabelBarCode?.(options)
    },

    async drawLabelQrCode(options) {
      await ensureSdkReady()
      ensurePlugin('drawLabelQrCode').drawLabelQrCode?.(options)
    },

    async drawLabelLine(options) {
      await ensureSdkReady()
      ensurePlugin('drawLabelLine').drawLabelLine?.(options)
    },

    async drawLabelGraph(options) {
      await ensureSdkReady()
      ensurePlugin('drawLabelGraph').drawLabelGraph?.(options)
    },

    async drawLabelImage(options) {
      await ensureSdkReady()
      ensurePlugin('drawLabelImage').drawLabelImage?.(options)
    },

    async generateLabelJson() {
      await ensureSdkReady()
      return ensurePlugin('generateLabelJson').generateLabelJson?.()
    },

    async printData(data, options = {}) {
      await ensureSdkReady()
      const plugin = ensurePlugin('printData')
      await invokeCallback<void>((resolve, reject) => {
        plugin.printData?.(data, options, (result) => {
          if (Number(result?.code) === 0) {
            resolve()
            return
          }
          reject(new Error(result?.msg || result?.message || '打印失败'))
        })
      })
    },
  }
}
