/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_ENV_NAME: string
  readonly VITE_ENABLE_MOCK?: string
  readonly VITE_ENOW_APP_ID: string
  readonly VITE_ENOW_APP_SECRET: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare global {
  interface EnowPrinterDevice {
    name: string
    address: string
    rssi?: string | number
    deviceType?: number
  }

  interface EnowPrinterPlugin {
    isNativePluginReady?: () => boolean
    getNativePluginName?: () => string
    searchBluetoothDevices?: () => Promise<EnowPrinterDevice[]>
    connect?: (options?: Partial<EnowPrinterDevice> & Record<string, unknown>) => Promise<void>
    disconnect?: () => Promise<void>
    isConnected?: () => Promise<boolean>
    getConnectedDevice?: () => EnowPrinterDevice | null
    print?: (
      template: string,
      data: Record<string, unknown>,
      options?: Record<string, unknown>,
    ) => Promise<void>
    startJob?: (options?: Record<string, unknown>) => Promise<void>
    initDrawingBoard?: (options: Record<string, unknown>) => Promise<void>
    drawLabelText?: (options: Record<string, unknown>) => Promise<void>
    drawLabelBarCode?: (options: Record<string, unknown>) => Promise<void>
    drawLabelQrCode?: (options: Record<string, unknown>) => Promise<void>
    drawLabelLine?: (options: Record<string, unknown>) => Promise<void>
    drawLabelGraph?: (options: Record<string, unknown>) => Promise<void>
    drawLabelImage?: (options: Record<string, unknown>) => Promise<void>
    generateLabelJson?: () => Promise<string>
    printData?: (data: unknown, options?: Record<string, unknown>) => Promise<void>
  }

  interface Uni {
    $enowPrinter?: EnowPrinterPlugin
  }
}

export {}
