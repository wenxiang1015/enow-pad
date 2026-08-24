export interface SamplePrintLabelElement {
  type: 'text' | 'image' | 'barcode' | 'qrcode' | 'line' | 'graph'
  params: Record<string, unknown>
}

export interface SamplePrintLabelPage {
  InitDrawingBoardParam: {
    width: number
    height: number
    rotate?: number
  }
  elements: SamplePrintLabelElement[]
}

async function drawNativeElement(
  printer: EnowPrinterPlugin,
  element: SamplePrintLabelElement,
) {
  const params = element.params
  if (!params) {
    return
  }

  switch (element.type) {
    case 'text':
      await printer.drawLabelText?.(params)
      return
    case 'image':
      await printer.drawLabelImage?.(params)
      return
    case 'barcode':
      await printer.drawLabelBarCode?.(params)
      return
    case 'qrcode':
      await printer.drawLabelQrCode?.(params)
      return
    case 'line':
      await printer.drawLabelLine?.(params)
      return
    case 'graph':
      await printer.drawLabelGraph?.(params)
      return
    default:
      return
  }
}

export async function printSampleLabelPagesNative(
  pages: SamplePrintLabelPage[],
  copies = 1,
) {
  const printer = uni.$enowPrinter
  if (!printer?.startJob) {
    throw new Error('当前 App 未集成精臣打印原生插件')
  }

  const connected = await printer.isConnected?.().catch(() => false)
  if (!connected) {
    throw new Error('打印机未连接')
  }

  const printCopies = Math.max(Number(copies) || 1, 1)
  const totalCount = pages.length * printCopies
  await printer.startJob({
    totalCount,
    density: 3,
    labelType: 1,
    printMode: 1,
  })

  for (const page of pages) {
    const board = page.InitDrawingBoardParam
    await printer.initDrawingBoard?.({
      width: board.width,
      height: board.height,
      rotate: board.rotate ?? 0,
    })
    for (const element of page.elements) {
      await drawNativeElement(printer, element)
    }
    const printData = await printer.generateLabelJson?.()
    await printer.printData?.(printData, {
      printQuantity: printCopies,
    })
  }
}

export async function ensureNativePrinterConnected() {
  const printer = uni.$enowPrinter
  if (!printer?.isConnected) {
    return false
  }
  return printer.isConnected().catch(() => false)
}

export async function readImageFileAsBase64(filePath: string): Promise<string> {
  // #ifdef APP-PLUS
  return new Promise((resolve, reject) => {
    plus.io.resolveLocalFileSystemURL(filePath, (entry) => {
      ;(entry as unknown as PlusIoFileEntry).file((file) => {
        const reader = new plus.io.FileReader()
        reader.onload = (event) => {
          const result = String((event.target as { result?: string })?.result || '')
          resolve(result.includes(',') ? result.split(',')[1] : result)
        }
        reader.onerror = reject
        reader.readAsDataURL(file)
      }, reject)
    }, reject)
  })
  // #endif
  return Promise.reject(new Error('仅 App 端支持读取本地图片'))
}
