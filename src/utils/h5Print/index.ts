/**
 * utils/h5Print - H5 公共打印入口。
 * 与 utils/print（蓝牙 / TSPL 等）分开，避免命名和能力混淆。
 */

export {
  CLODOP_DOWNLOAD_URL,
  DEFAULT_H5_PRINTER_CONFIG,
  assertPrinterLanguageCompatible,
  detectCLodop,
  ensureCLodop,
  ensurePrinterReady,
  filterPhysicalPrinters,
  isH5PrintSupported,
  isPrinterConfigured,
  isVirtualPrinter,
  listPhysicalPrinters,
  listPrinters,
  loadPrinterConfig,
  pickPreferredPrinter,
  printLabelImage,
  promptSelectPrinter,
  savePrinterConfig,
  sendLabelRaw,
  sortPrinters,
  type EnsurePrinterOptions,
  type H5PrinterConfig,
} from '@/utils/h5Print/h5PrintClient'

export {
  canvasToPplb,
  canvasToPrinterCommand,
  canvasToTspl,
  canvasToZpl,
  mmToPx,
} from '@/utils/h5Print/h5PrintCanvas'

export {
  buildSemiFinishedLabelCommand,
  drawSemiFinishedLabel,
  printSemiFinishedLabel,
  type SemiFinishedLabelData,
} from '@/utils/h5Print/labels/h5PrintSemiFinishedLabel'
