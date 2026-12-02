/**
 * utils/h5Print - H5 专用打印客户端（C-Lodop RAW）。
 *
 * 与 utils/print（如蓝牙 TSPL 模板）区分开：本目录只服务 H5 + USB 标签机。
 * 适用范围：立象 Argox CP-2140M（PPLB）；其它机可走 ZPL / TSPL。
 * 需本机安装并启动 C-Lodop，不新增 npm 依赖；不影响 App 原生体积。
 */

export const CLODOP_DOWNLOAD_URL = 'http://www.lodop.net/download.html'

export const H5_LABEL_PRINTER_KEY = 'enowPadH5LabelPrinterConfig'

export interface H5PrinterConfig {
  printerName: string
  widthMm: number
  heightMm: number
  dpi: number
  copies: number
  language: 'auto' | 'zpl' | 'tspl' | 'pplb'
}

export const DEFAULT_H5_PRINTER_CONFIG: H5PrinterConfig = {
  printerName: '',
  widthMm: 100,
  heightMm: 70,
  dpi: 203,
  copies: 1,
  language: 'pplb',
}

const CLODOP_SCRIPT_URLS = [
  'http://localhost:8000/CLodopfuncs.js?priority=1',
  'http://127.0.0.1:8000/CLodopfuncs.js?priority=1',
  'http://localhost:18000/CLodopfuncs.js?priority=0',
  'http://127.0.0.1:18000/CLodopfuncs.js?priority=0',
  'https://localhost:8443/CLodopfuncs.js?priority=1',
  'https://127.0.0.1:8443/CLodopfuncs.js?priority=1',
]

const TSPL_PRINTER_RE = /gprinter|gainscha|佳博|gp-?\d|tsc|ttp-|te(\d{3}|200)|得力|deli|汉印|hprt|启锐|xprinter|芯烨/i
const ZPL_PRINTER_RE = /zebra|zdesigner|argox|cp-?2140|al-?4310|立象|sato|pplz/i
/** WPS / PDF / XPS / OneNote 等虚拟机，不能用于标签 RAW 出纸 */
const VIRTUAL_PRINTER_RE = /wps|pdf|xps|onenote|fax|传真|microsoft\s*print\s*to|导出为|virtual\s*printer/i
/** 优先真机。CP-2140M 默认 PPLB */
const PREFERRED_PRINTER_RE = /argox|cp-?2140|al-?4310|立象|tsc|zebra|gainscha|佳博|得力|deli|pplz|pplb/i
const PPLZ_PRINTER_RE = /pplz/i
const PPLB_OR_PPLA_RE = /pplb|ppla/i

export type H5PrinterLanguage = 'zpl' | 'tspl' | 'pplb'

export interface EnsurePrinterOptions extends Partial<H5PrinterConfig> {
  /** 强制弹出打印机选择（即使本地已保存） */
  forceSelect?: boolean
  /** 自定义选择器；默认 uni.showActionSheet */
  selectPrinter?: (printers: string[]) => Promise<string>
}

interface LodopInstance {
  PRINT_INIT: (name: string) => void
  GET_PRINTER_COUNT: () => number
  GET_PRINTER_NAME: (index: number) => string
  SET_PRINTER_INDEXA: (name: string) => boolean | number
  SET_PRINT_MODE?: (mode: string, value: string | number | boolean) => boolean | number
  SET_PRINT_PAGESIZE?: (orient: number, width: number, height: number, name: string) => void
  ADD_PRINT_IMAGE?: (top: number | string, left: number | string, width: number | string, height: number | string, html: string) => void
  SET_PRINT_STYLEA?: (index: number, styleName: string, value: string | number) => void
  PRINT?: () => boolean | number
  SEND_PRINT_RAWDATA?: (data: string) => boolean | number
}

declare global {
  interface Window {
    getCLodop?: () => LodopInstance
    LODOP?: LodopInstance
  }
}

let loadPromise: Promise<LodopInstance> | null = null

export function isH5PrintSupported() {
  if (typeof window === 'undefined' || typeof document === 'undefined')
    return false
  try {
    const platform = String(uni.getSystemInfoSync()?.uniPlatform || '').toLowerCase()
    // web = H5；其余 App / 小程序不走 C-Lodop
    return !platform || platform === 'web'
  }
  catch {
    return true
  }
}

function getLodopSafe(): LodopInstance | null {
  if (!isH5PrintSupported())
    return null
  try {
    if (typeof window.getCLodop === 'function') {
      const lodop = window.getCLodop()
      if (lodop)
        return lodop
    }
  }
  catch {
    // C-Lodop 未就绪时可能抛错
  }
  return window.LODOP || null
}

function appendScriptOnce(src: string, index: number) {
  const marker = `lodop-script-${index}`
  if (document.getElementById(marker))
    return
  const script = document.createElement('script')
  script.id = marker
  script.src = src
  script.async = true
  document.body.appendChild(script)
}

export function ensureCLodop(timeoutMs = 4000) {
  if (!isH5PrintSupported())
    return Promise.reject(new Error('标签打印仅支持 H5，请在电脑浏览器中使用'))

  const existed = getLodopSafe()
  if (existed)
    return Promise.resolve(existed)
  if (loadPromise)
    return loadPromise

  loadPromise = new Promise<LodopInstance>((resolve, reject) => {
    CLODOP_SCRIPT_URLS.forEach(appendScriptOnce)
    const started = Date.now()
    const timer = setInterval(() => {
      const lodop = getLodopSafe()
      if (lodop) {
        clearInterval(timer)
        resolve(lodop)
        return
      }
      if (Date.now() - started > timeoutMs) {
        clearInterval(timer)
        loadPromise = null
        reject(new Error(`未检测到打印服务，请安装并启动 C-Lodop（${CLODOP_DOWNLOAD_URL}）`))
      }
    }, 200)
  })
  return loadPromise
}

export function detectCLodop() {
  return ensureCLodop().then(() => true).catch(() => false)
}

export function listPrinters() {
  return ensureCLodop().then((lodop) => {
    const count = Number(lodop.GET_PRINTER_COUNT()) || 0
    const printers: string[] = []
    for (let i = 0; i < count; i++) {
      const name = lodop.GET_PRINTER_NAME(i)
      if (name)
        printers.push(name)
    }
    return printers
  })
}

export function isVirtualPrinter(printerName: string) {
  return VIRTUAL_PRINTER_RE.test(String(printerName || ''))
}

export function filterPhysicalPrinters(printers: string[]) {
  return (printers || [])
    .map(name => String(name || '').trim())
    .filter(name => !!name && !isVirtualPrinter(name))
}

/** 仅返回可用真机（已排除 WPS/PDF 等虚拟机） */
export async function listPhysicalPrinters() {
  return filterPhysicalPrinters(await listPrinters())
}

export function guessPrinterLanguage(printerName: string): H5PrinterLanguage {
  const name = String(printerName || '')
  if (PPLB_OR_PPLA_RE.test(name) && !PPLZ_PRINTER_RE.test(name))
    return 'pplb'
  if (/cp-?2140m/i.test(name) && !PPLZ_PRINTER_RE.test(name))
    return 'pplb'
  if (TSPL_PRINTER_RE.test(name) && !ZPL_PRINTER_RE.test(name))
    return 'tspl'
  return 'zpl'
}

export function resolvePrinterLanguage(config?: Partial<H5PrinterConfig>): H5PrinterLanguage {
  const lang = String(config?.language || 'auto').toLowerCase()
  if (lang === 'zpl' || lang === 'tspl' || lang === 'pplb')
    return lang
  return guessPrinterLanguage(config?.printerName || '')
}

function printerRank(name: string, language?: H5PrinterLanguage) {
  let score = 0
  if (language === 'pplb' && PPLB_OR_PPLA_RE.test(name) && !PPLZ_PRINTER_RE.test(name))
    score += 100
  else if (language !== 'pplb' && PPLZ_PRINTER_RE.test(name))
    score += 100
  if (PREFERRED_PRINTER_RE.test(name))
    score += 10
  if (language === 'pplb' && PPLZ_PRINTER_RE.test(name))
    score -= 50
  if (language === 'zpl' && PPLB_OR_PPLA_RE.test(name) && !PPLZ_PRINTER_RE.test(name))
    score -= 50
  return score
}

export function sortPrinters(printers: string[], language?: H5PrinterLanguage) {
  return [...(printers || [])].sort((left, right) => {
    const rank = printerRank(right, language) - printerRank(left, language)
    if (rank)
      return rank
    return left.localeCompare(right, 'zh-CN')
  })
}

export function pickPreferredPrinter(printers: string[], language?: H5PrinterLanguage) {
  const list = sortPrinters(filterPhysicalPrinters(printers), language)
  if (language === 'pplb') {
    return list.find(name => PPLB_OR_PPLA_RE.test(name) && !PPLZ_PRINTER_RE.test(name)) || ''
  }
  const pplz = list.find(name => PPLZ_PRINTER_RE.test(name))
  if (pplz)
    return pplz
  const preferred = list.find(name => PREFERRED_PRINTER_RE.test(name) && !PPLB_OR_PPLA_RE.test(name))
  return preferred || list[0] || ''
}

/**
 * CP-2140M 现场机只认 PPLB。ZPL 发到该机不会走纸。
 */
export function assertPrinterLanguageCompatible(printerName: string, language: H5PrinterLanguage) {
  const name = String(printerName || '')
  if (language === 'zpl' && PPLB_OR_PPLA_RE.test(name) && !PPLZ_PRINTER_RE.test(name)) {
    throw new Error(
      `当前打印机「${name}」是 PPLB/PPLA，不能接收 ZPL。请改用 PPLB 指令，或选择支持 PPLZ 的机型`,
    )
  }
  if (language === 'pplb' && PPLZ_PRINTER_RE.test(name) && !PPLB_OR_PPLA_RE.test(name)) {
    throw new Error(
      `当前打印机「${name}」是 PPLZ。这台 CP-2140M 只认 PPLB，请选择「Argox CP-2140M PPLB」`,
    )
  }
}

/**
 * 弹出本机真机列表供选择；取消则抛错。
 */
export function promptSelectPrinter(printers: string[]) {
  const list = sortPrinters(filterPhysicalPrinters(printers))
  if (!list.length) {
    return Promise.reject(new Error('未发现可用标签打印机（已排除 WPS/PDF 等虚拟机），请安装 Argox 驱动并连接 USB'))
  }
  if (list.length === 1)
    return Promise.resolve(list[0]!)

  return new Promise<string>((resolve, reject) => {
    uni.showActionSheet({
      itemList: list,
      success: (res) => {
        const name = list[res.tapIndex]
        if (!name) {
          reject(new Error('请选择打印机'))
          return
        }
        resolve(name)
      },
      fail: () => reject(new Error('用户取消选择打印机')),
    })
  })
}

export function applyPrinterPreset(config: H5PrinterConfig, printerName: string) {
  const name = String(printerName || config.printerName || '')
  if (/argox|al-?4310|立象/i.test(name) && !/cp-?2140/i.test(name))
    config.dpi = 300
  else if (/cp-?2140/i.test(name))
    config.dpi = 203
  else if (guessPrinterLanguage(name) === 'tspl')
    config.dpi = 203
  return config
}

function normalizeLanguage(value: unknown): H5PrinterConfig['language'] {
  const lang = String(value || 'auto').toLowerCase()
  if (lang === 'zpl' || lang === 'tspl' || lang === 'pplb' || lang === 'auto')
    return lang
  return 'auto'
}

export function loadPrinterConfig(): H5PrinterConfig {
  try {
    const raw = uni.getStorageSync(H5_LABEL_PRINTER_KEY)
    if (!raw)
      return { ...DEFAULT_H5_PRINTER_CONFIG }
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    return {
      printerName: String(parsed?.printerName || ''),
      widthMm: Number(parsed?.widthMm) > 0 ? Number(parsed.widthMm) : DEFAULT_H5_PRINTER_CONFIG.widthMm,
      heightMm: Number(parsed?.heightMm) > 0 ? Number(parsed.heightMm) : DEFAULT_H5_PRINTER_CONFIG.heightMm,
      dpi: Number(parsed?.dpi) === 300 ? 300 : 203,
      copies: Math.max(1, Number.parseInt(String(parsed?.copies ?? 1), 10) || 1),
      language: normalizeLanguage(parsed?.language),
    }
  }
  catch {
    return { ...DEFAULT_H5_PRINTER_CONFIG }
  }
}

export function savePrinterConfig(config: Partial<H5PrinterConfig>) {
  const next: H5PrinterConfig = {
    printerName: String(config?.printerName || ''),
    widthMm: Number(config?.widthMm) > 0 ? Number(config.widthMm) : DEFAULT_H5_PRINTER_CONFIG.widthMm,
    heightMm: Number(config?.heightMm) > 0 ? Number(config.heightMm) : DEFAULT_H5_PRINTER_CONFIG.heightMm,
    dpi: Number(config?.dpi) === 300 ? 300 : 203,
    copies: Math.max(1, Number.parseInt(String(config?.copies ?? 1), 10) || 1),
    language: normalizeLanguage(config?.language),
  }
  uni.setStorageSync(H5_LABEL_PRINTER_KEY, JSON.stringify(next))
  return next
}

export function isPrinterConfigured(config?: Partial<H5PrinterConfig>) {
  return !!(config && String(config.printerName || '').trim())
}

function applyPrinterIndex(lodop: LodopInstance, options: Partial<H5PrinterConfig>) {
  const printerName = String(options.printerName || '').trim()
  const widthMm = Number(options.widthMm) || DEFAULT_H5_PRINTER_CONFIG.widthMm
  const heightMm = Number(options.heightMm) || DEFAULT_H5_PRINTER_CONFIG.heightMm
  const dpi = Number(options.dpi) || DEFAULT_H5_PRINTER_CONFIG.dpi
  const copies = Math.max(1, Number.parseInt(String(options.copies ?? 1), 10) || 1)
  const language = resolvePrinterLanguage(options)
  if (!printerName)
    throw new Error('请先选择打印机')
  const selected = lodop.SET_PRINTER_INDEXA(printerName)
  // 序号 0 是第一台打印机，只把失败（false / -1）当成选机失败
  if (selected === false || selected === -1)
    throw new Error(`无法使用打印机「${printerName}」，请重新选择`)
  return { printerName, widthMm, heightMm, dpi, copies, language } as H5PrinterConfig
}

function assertPrintSent(ok: boolean | number | undefined) {
  if (ok === false || ok === 0)
    throw new Error('发送到打印机失败')
}

/**
 * 发送 RAW 指令（PPLB / ZPL / TSPL）到本机打印机。
 */
export async function sendLabelRaw(
  jobName: string,
  command: string,
  options?: Partial<H5PrinterConfig>,
) {
  if (!command?.trim())
    throw new Error('标签数据为空')
  const lodop = await ensureCLodop()
  if (typeof lodop.SEND_PRINT_RAWDATA !== 'function')
    throw new Error('当前打印控件不支持 RAW 指令，请升级 C-Lodop')

  const config = { ...loadPrinterConfig(), ...options }
  lodop.PRINT_INIT(jobName)
  const setup = applyPrinterIndex(lodop, config)
  assertPrinterLanguageCompatible(setup.printerName, setup.language)
  // RAW 透传不要设页面尺寸，避免 Seagull 按版式任务处理而吞掉指令

  const copies = setup.copies
  for (let i = 0; i < copies; i++) {
    if (i > 0) {
      lodop.PRINT_INIT(jobName)
      applyPrinterIndex(lodop, setup)
    }
    assertPrintSent(lodop.SEND_PRINT_RAWDATA(command))
  }
  return setup
}

/**
 * 用驱动绘制图片。CP-2140M 的 PPLB 原始画线指令会把 USB 堵住，测试页走的是这条路径。
 */
export async function printLabelImage(
  jobName: string,
  canvas: HTMLCanvasElement,
  options?: Partial<H5PrinterConfig>,
) {
  const lodop = await ensureCLodop()
  if (typeof lodop.ADD_PRINT_IMAGE !== 'function' || typeof lodop.PRINT !== 'function')
    throw new Error('当前打印控件不支持图片打印，请升级 C-Lodop')

  const config = { ...loadPrinterConfig(), ...options }
  // 直接传 data URL。包一层 img 时，C-Lodop 不等图片加载就会打出空白
  const imageSrc = canvas.toDataURL('image/png')
  const copies = Math.max(1, Number.parseInt(String(config.copies ?? 1), 10) || 1)

  const submit = () => {
    lodop.PRINT_INIT(jobName)
    const setup = applyPrinterIndex(lodop, config)
    assertPrinterLanguageCompatible(setup.printerName, setup.language)
    if (typeof lodop.SET_PRINT_MODE === 'function')
      lodop.SET_PRINT_MODE('POS_BASEON_PAPER', 1)
    // 这台 PPLB 驱动的纸张是「4 x 3」。自定义 100×70 会被忽略，只走出一截空白
    if (typeof lodop.SET_PRINT_PAGESIZE === 'function')
      lodop.SET_PRINT_PAGESIZE(1, 0, 0, '4 x 3')
    lodop.ADD_PRINT_IMAGE!(0, 0, '100%', '100%', imageSrc)
    if (typeof lodop.SET_PRINT_STYLEA === 'function') {
      lodop.SET_PRINT_STYLEA(0, 'Stretch', 1)
      lodop.SET_PRINT_STYLEA(0, 'HtmWaitMilSecs', 1000)
    }
    assertPrintSent(lodop.PRINT!())
    return setup
  }

  let setup = submit()
  for (let i = 1; i < copies; i++)
    setup = submit()
  return setup
}

function isLanguageCompatible(printerName: string, language: H5PrinterLanguage) {
  if (language === 'zpl' && PPLB_OR_PPLA_RE.test(printerName) && !PPLZ_PRINTER_RE.test(printerName))
    return false
  if (language === 'pplb' && (!PPLB_OR_PPLA_RE.test(printerName) || PPLZ_PRINTER_RE.test(printerName)))
    return false
  return true
}

/**
 * 确保有可用真机：排除虚拟机与语言不兼容机型；已保存且兼容则复用；否则自动选匹配驱动。
 */
export async function ensurePrinterReady(options?: EnsurePrinterOptions) {
  const config = { ...loadPrinterConfig(), ...options }
  const physical = await listPhysicalPrinters()
  if (!physical.length) {
    throw new Error('未发现可用标签打印机（已排除 WPS/PDF 等虚拟机），请安装 Argox 驱动并连接 USB')
  }

  const resolvedLanguage: H5PrinterLanguage = config.language === 'tspl' || config.language === 'zpl' || config.language === 'pplb'
    ? config.language
    : guessPrinterLanguage(pickPreferredPrinter(physical, 'pplb') || physical[0] || '')

  const usable = sortPrinters(
    physical.filter(name => isLanguageCompatible(name, resolvedLanguage)),
    resolvedLanguage,
  )
  if (!usable.length) {
    throw new Error(
      resolvedLanguage === 'pplb'
        ? '未找到 PPLB 打印机。请安装并选择「Argox CP-2140M PPLB」'
        : resolvedLanguage === 'zpl'
          ? '未找到兼容 ZPL 的打印机。请安装并选择 PPLZ 打印机'
          : '未找到兼容的标签打印机，请检查驱动安装',
    )
  }

  const savedName = String(config.printerName || '').trim()
  const savedOk = !!savedName
    && usable.includes(savedName)
    && !isVirtualPrinter(savedName)
    && isLanguageCompatible(savedName, resolvedLanguage)

  let printerName = ''
  if (!options?.forceSelect && savedOk) {
    printerName = savedName
  }
  else if (!options?.forceSelect) {
    printerName = pickPreferredPrinter(usable, resolvedLanguage) || usable[0]!
  }
  else {
    const select = options?.selectPrinter || promptSelectPrinter
    printerName = await select(usable)
  }

  config.printerName = printerName
  config.language = resolvedLanguage
  applyPrinterPreset(config, printerName)
  assertPrinterLanguageCompatible(printerName, resolvedLanguage)
  return savePrinterConfig(config)
}
