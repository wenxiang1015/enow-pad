/**
 * utils/h5Print - Canvas 转热敏机 RAW（PPLB / ZPL / TSPL）。
 * 仅供 H5 打印链路使用，与 utils/print 下的蓝牙 TSPL 模板区分。
 * CP-2140M 现场机为 PPLB，中文标签用 LO 画点，避免内置字库没有汉字。
 */

export function mmToPx(mm: number, dpi: number) {
  return Math.max(1, Math.round((Number(mm) * Number(dpi)) / 25.4))
}

function packCanvas1Bit(canvas: HTMLCanvasElement) {
  const width = canvas.width
  const height = canvas.height
  const ctx = canvas.getContext('2d')
  if (!ctx)
    throw new Error('无法读取标签画布')
  const imageData = ctx.getImageData(0, 0, width, height).data
  const bytesPerRow = Math.ceil(width / 8)
  const bytes = new Uint8Array(bytesPerRow * height)
  let index = 0
  for (let y = 0; y < height; y++) {
    for (let col = 0; col < bytesPerRow; col++) {
      let byte = 0
      for (let bit = 0; bit < 8; bit++) {
        const x = col * 8 + bit
        if (x >= width)
          continue
        const offset = (y * width + x) * 4
        const gray = (imageData[offset] + imageData[offset + 1] + imageData[offset + 2]) / 3
        if (gray < 160)
          byte |= (128 >> bit)
      }
      bytes[index++] = byte
    }
  }
  return { width, height, bytesPerRow, totalBytes: bytes.length, bytes }
}

function bytesToHex(bytes: Uint8Array) {
  const hex = new Array(bytes.length)
  for (let i = 0; i < bytes.length; i++) {
    const part = bytes[i]!.toString(16)
    hex[i] = part.length < 2 ? `0${part}` : part
  }
  return hex.join('')
}

export function canvasToZpl(canvas: HTMLCanvasElement, widthMm: number, heightMm: number, dpi: number) {
  const packed = packCanvas1Bit(canvas)
  const pw = mmToPx(widthMm, dpi)
  const ll = mmToPx(heightMm, dpi)
  // ^MTD：热敏（Direct Thermal）；无碳带时若走 ^MTT/驱动热转印会双灯交替闪报 Ribbon Out
  return `^XA^MTD^PW${pw}^LL${ll}^LH0,0^PR2^FO0,0^GFA,${packed.totalBytes},${packed.totalBytes},${packed.bytesPerRow},${bytesToHex(packed.bytes)}^FS^XZ\r\n`
}

function isBlackPixel(data: Uint8ClampedArray, width: number, x: number, y: number) {
  const offset = (y * width + x) * 4
  return (data[offset]! + data[offset + 1]! + data[offset + 2]!) / 3 < 160
}

/**
 * PPLB（EPL）：用 LO 拼点阵，全程 ASCII。
 * CP-2140M 不认 ZPL；GW 位图含 0x00，C-Lodop 容易截断。
 */
export function canvasToPplb(canvas: HTMLCanvasElement, widthMm: number, heightMm: number, dpi: number) {
  const width = canvas.width
  const height = canvas.height
  const ctx = canvas.getContext('2d')
  if (!ctx)
    throw new Error('无法读取标签画布')
  const data = ctx.getImageData(0, 0, width, height).data
  const black = new Uint8Array(width * height)
  for (let i = 0; i < black.length; i++) {
    const offset = i * 4
    if ((data[offset]! + data[offset + 1]! + data[offset + 2]!) / 3 < 160)
      black[i] = 1
  }
  const consumed = new Uint8Array(width * height)
  const labelWidth = Math.max(width, mmToPx(widthMm, dpi))
  const lines: string[] = [
    'N',
    `q${labelWidth}`,
    `Q${height},16`,
  ]
  for (let y = 0; y < height; y++) {
    let x = 0
    while (x < width) {
      while (x < width && (!black[y * width + x] || consumed[y * width + x]))
        x++
      if (x >= width)
        break
      const start = x
      while (x < width && black[y * width + x] && !consumed[y * width + x])
        x++
      const run = x - start
      let boxHeight = 1
      while (y + boxHeight < height) {
        const row = (y + boxHeight) * width
        let solid = true
        for (let i = 0; i < run; i++) {
          if (!black[row + start + i] || consumed[row + start + i]) {
            solid = false
            break
          }
        }
        if (!solid)
          break
        boxHeight++
      }
      for (let row = 0; row < boxHeight; row++) {
        const base = (y + row) * width + start
        consumed.fill(1, base, base + run)
      }
      lines.push(`LO${start},${y},${run},${boxHeight}`)
    }
  }
  lines.push('P1')
  return `${lines.join('\r\n')}\r\n`
}

/**
 * TSPL：用 BAR 拼点阵，全程 ASCII，避免部分机型 BITMAP 异常。
 */
export function canvasToTspl(canvas: HTMLCanvasElement, widthMm: number, heightMm: number) {
  const width = canvas.width
  const height = canvas.height
  const ctx = canvas.getContext('2d')
  if (!ctx)
    throw new Error('无法读取标签画布')
  const data = ctx.getImageData(0, 0, width, height).data
  const lines: string[] = [
    `SIZE ${Number(widthMm)} mm,${Number(heightMm)} mm`,
    'GAP 2 mm,0 mm',
    'DIRECTION 1',
    'REFERENCE 0,0',
    'CLS',
  ]

  for (let y = 0; y < height; y++) {
    let x = 0
    while (x < width) {
      while (x < width && !isBlackPixel(data, width, x, y))
        x++
      if (x >= width)
        break
      const start = x
      while (x < width && isBlackPixel(data, width, x, y))
        x++
      const run = x - start
      if (run > 0)
        lines.push(`BAR ${start},${y},${run},1`)
    }
  }
  lines.push('PRINT 1,1')
  return `${lines.join('\r\n')}\r\n`
}

export function canvasToPrinterCommand(
  canvas: HTMLCanvasElement,
  widthMm: number,
  heightMm: number,
  dpi: number,
  language: 'zpl' | 'tspl' | 'pplb' = 'pplb',
) {
  if (language === 'tspl')
    return canvasToTspl(canvas, widthMm, heightMm)
  if (language === 'zpl')
    return canvasToZpl(canvas, widthMm, heightMm, dpi)
  return canvasToPplb(canvas, widthMm, heightMm, dpi)
}
