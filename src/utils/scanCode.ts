export type ScanCodeType = 'barCode' | 'qrCode' | 'datamatrix' | 'pdf417'

export interface ScanCodeRequest {
  scanType?: ScanCodeType[]
}

export interface ScanCodeSuccess {
  result: string
  scanType: string
  charSet: string
  path: string
  errMsg: string
}

interface PendingScan {
  scanType: ScanCodeType[]
  resolve: (result: ScanCodeSuccess) => void
  reject: (error: { errMsg: string }) => void
}

const DEFAULT_SCAN_TYPE: ScanCodeType[] = ['qrCode', 'barCode']

let pending: PendingScan | null = null
let inflight: Promise<ScanCodeSuccess> | null = null

function isAppPlus() {
  return typeof plus !== 'undefined' && typeof plus.barcode?.create === 'function'
}

function normalizeScanType(scanType?: ScanCodeType[]) {
  return scanType?.length ? [...scanType] : [...DEFAULT_SCAN_TYPE]
}

function toSuccess(result: UniApp.ScanCodeSuccessRes): ScanCodeSuccess {
  return {
    result: String(result?.result || ''),
    scanType: String(result?.scanType || ''),
    charSet: String(result?.charSet || ''),
    path: String(result?.path || ''),
    errMsg: 'scanCode:ok',
  }
}

function scanWithSystem(scanType: ScanCodeType[]) {
  return new Promise<ScanCodeSuccess>((resolve, reject) => {
    uni.scanCode({
      onlyFromCamera: true,
      autoZoom: true,
      autoDecodeCharSet: true,
      scanType,
      success: result => resolve(toSuccess(result)),
      fail: error => reject(error),
    })
  })
}

/**
 * App 端打开铺满当前屏幕的扫码页。
 * 平板横屏走系统扫码页时，预览分辨率低、条码占比小，识别率会明显低于手机。
 */
export function scanCode(options: ScanCodeRequest = {}) {
  if (inflight)
    return inflight

  const scanType = normalizeScanType(options.scanType)
  inflight = new Promise<ScanCodeSuccess>((resolve, reject) => {
    if (!isAppPlus()) {
      scanWithSystem(scanType).then(resolve, reject)
      return
    }
    pending = { scanType, resolve, reject }
    uni.navigateTo({
      url: '/pages/common/barcodeScan',
      fail: () => {
        pending = null
        scanWithSystem(scanType).then(resolve, reject)
      },
    })
  }).finally(() => {
    inflight = null
  })
  return inflight
}

export function peekPendingScanType() {
  return pending?.scanType?.length ? [...pending.scanType] : [...DEFAULT_SCAN_TYPE]
}

export function finishPendingScan(result: string, scanType = '', path = '', charSet = '') {
  const current = pending
  pending = null
  current?.resolve({
    result,
    scanType,
    charSet,
    path,
    errMsg: 'scanCode:ok',
  })
}

export function cancelPendingScan(errMsg = 'scanCode:fail cancel') {
  const current = pending
  pending = null
  current?.reject({ errMsg })
}

export function toPlusBarcodeFilters(scanType: ScanCodeType[]) {
  const barcode = plus.barcode
  const filters: number[] = []
  const add = (value?: number) => {
    if (typeof value === 'number')
      filters.push(value)
  }
  if (scanType.includes('qrCode'))
    add(barcode.QR)
  if (scanType.includes('barCode')) {
    add(barcode.CODE128)
    add(barcode.CODE39)
    add(barcode.CODE93)
    add(barcode.EAN13)
    add(barcode.EAN8)
    add(barcode.CODABAR)
    add(barcode.ITF)
    add(barcode.UPCA)
    add(barcode.UPCE)
  }
  if (scanType.includes('datamatrix'))
    add(barcode.DATAMATRIX)
  if (scanType.includes('pdf417'))
    add(barcode.PDF417)
  if (!filters.length)
    add(barcode.QR)
  return filters
}

export function barcodeTypeName(type: number) {
  const barcode = plus.barcode
  const names: Array<[number | undefined, string]> = [
    [barcode.QR, 'QR_CODE'],
    [barcode.EAN13, 'EAN_13'],
    [barcode.EAN8, 'EAN_8'],
    [barcode.CODE128, 'CODE_128'],
    [barcode.CODE39, 'CODE_39'],
    [barcode.CODE93, 'CODE_93'],
    [barcode.CODABAR, 'CODABAR'],
    [barcode.ITF, 'ITF'],
    [barcode.UPCA, 'UPC_A'],
    [barcode.UPCE, 'UPC_E'],
    [barcode.DATAMATRIX, 'DATA_MATRIX'],
    [barcode.PDF417, 'PDF_417'],
  ]
  return names.find(([value]) => value === type)?.[1] || String(type)
}
