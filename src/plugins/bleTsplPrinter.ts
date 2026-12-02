/**
 * 经典蓝牙 SPP + TSPL 标签打印（安卓手持终端）。
 *
 * 蓝牙限制范围：
 * - 仅支持经典蓝牙 SPP + TSPL 指令机：得力 / 佳博 / TSC / 芯烨等通用热敏机
 * - 不支持精臣（Niimbot）：精臣走私有协议 + JCSDK 原生插件，不认 TSPL
 * - 「打印成功」只表示 TSPL 字节已写入蓝牙通道，不代表所有品牌都会出纸
 */

export interface BlePrinterDevice {
  name: string
  address: string
  rssi?: number
}

const SPP_UUID = '00001101-0000-1000-8000-00805F9B34FB'
const DISCOVERY_TIMEOUT_MS = 6000
const CONNECT_TIMEOUT_MS = 12000
const PAIR_TIMEOUT_MS = 20000
const BOND_BONDED = 12
const BOND_NONE = 10
const COMMAND_BATCH_CHARS = 160
const COMMAND_BATCH_GAP_MS = 12
const BINDING_STORAGE_KEY = 'mes_lot_day_line_ble_printer'

let socket: unknown = null
let outputStream: unknown = null
let connectedDevice: BlePrinterDevice | null = null
let discoveryReceiver: unknown = null
let connectChain: Promise<void> = Promise.resolve()
let printChain: Promise<void> = Promise.resolve()

function logPrinter(message: string, extra?: unknown) {
  if (typeof extra === 'undefined') {
    console.log(`[BLE-TSPL] ${message}`)
    return
  }
  console.log(`[BLE-TSPL] ${message}`, extra)
}

function readError(error: unknown) {
  if (error instanceof Error && error.message.trim())
    return error.message.trim()
  if (typeof error === 'string' && error.trim())
    return error.trim()
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>
    const text = String(record.errMsg || record.message || record.msg || '').trim()
    if (text && text !== '[object Object]')
      return text
  }
  try {
    if (error && typeof plus !== 'undefined' && plus.android) {
      const javaMessage = javaCall(error, 'getMessage')
      if (javaMessage)
        return String(javaMessage)
    }
  }
  catch {
    // ignore
  }
  return ''
}

function toPrinterError(error: unknown, fallback: string) {
  const raw = readError(error)
  logPrinter(fallback, error)
  if (!raw)
    return new Error(fallback)
  if (/permission|SecurityException|权限/i.test(raw))
    return new Error('蓝牙权限被拒绝，请在系统设置中允许蓝牙和定位')
  if (/socket|closed|timeout|timed out|Broken pipe|Connection reset|read failed/i.test(raw))
    return new Error('连接打印机失败，请确认打印机已开机且未被其他设备占用')
  if (raw.includes('Exception') || raw === '[object Object]')
    return new Error(fallback)
  return new Error(raw)
}

function assertAndroidBluetooth() {
  if (typeof plus === 'undefined' || !plus.android)
    throw new Error('蓝牙打印需要在安卓手持终端上使用')
}

function invokeJava(target: unknown, method: string, ...args: unknown[]) {
  return plus.android.invoke(target, method, ...args)
}

function bindJava<T>(target: T): T {
  if (target) {
    try {
      plus.android.importClass(target as never)
    }
    catch {
      // already imported
    }
  }
  return target
}

function javaCall(target: unknown, method: string, ...args: unknown[]) {
  const object = bindJava(target) as Record<string, (...params: unknown[]) => unknown> | null
  if (!object)
    return undefined
  const fn = object[method]
  if (typeof fn === 'function')
    return fn.apply(object, args)
  return invokeJava(object, method, ...args)
}

function sleep(ms: number) {
  return new Promise<void>(resolve => setTimeout(resolve, ms))
}

function getAndroidSdkVersion() {
  try {
    const BuildVersion = plus.android.importClass('android.os.Build$VERSION') as { SDK_INT?: number }
    return Number(BuildVersion.SDK_INT || 0)
  }
  catch {
    return 0
  }
}

function requestAndroidBluetoothPermission() {
  const platform = uni.getSystemInfoSync().platform
  if (platform !== 'android')
    return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    if (!plus.android?.requestPermissions) {
      resolve()
      return
    }
    const permissions = [
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
    ]
    if (getAndroidSdkVersion() >= 31) {
      permissions.push('android.permission.BLUETOOTH_SCAN', 'android.permission.BLUETOOTH_CONNECT')
    }
    plus.android.requestPermissions(
      permissions,
      (result) => {
        if (result.deniedAlways?.length || result.deniedPresent?.length) {
          reject(new Error('蓝牙或定位权限被拒绝，请在系统设置中开启'))
          return
        }
        resolve()
      },
      () => reject(new Error('蓝牙权限申请失败')),
    )
  })
}

async function prepareBluetooth() {
  assertAndroidBluetooth()
  await requestAndroidBluetoothPermission()
}

function getAdapter() {
  const main = bindJava(plus.android.runtimeMainActivity()) as {
    getSystemService?: (name: string) => { getAdapter?: () => unknown }
  }
  try {
    const manager = bindJava(main?.getSystemService?.('bluetooth'))
    const adapter = bindJava(manager?.getAdapter?.())
    if (adapter)
      return adapter
  }
  catch (error) {
    logPrinter('BluetoothManager 获取适配器失败', error)
  }
  try {
    const BluetoothAdapter = plus.android.importClass('android.bluetooth.BluetoothAdapter') as {
      getDefaultAdapter?: () => unknown
    }
    const adapter = bindJava(BluetoothAdapter.getDefaultAdapter?.())
    if (adapter)
      return adapter
  }
  catch (error) {
    logPrinter('BluetoothAdapter.getDefaultAdapter 失败', error)
  }
  throw new Error('系统蓝牙没有打开，请先在系统设置里打开蓝牙')
}

function ensureBluetoothEnabled(adapter: unknown) {
  if (javaCall(adapter, 'isEnabled'))
    return
  try {
    const main = plus.android.runtimeMainActivity()
    const Intent = plus.android.importClass('android.content.Intent') as unknown as new (action: string) => unknown
    javaCall(main, 'startActivity', new Intent('android.bluetooth.adapter.action.REQUEST_ENABLE'))
  }
  catch (error) {
    logPrinter('打开系统蓝牙设置失败', error)
  }
  throw new Error('请先打开蓝牙，再连接打印机')
}

function isPreferredPrinterName(name: string) {
  return /dl-|deli|得力|gp-|gprinter|佳博|tsc|xp-|打印机|printer|750w|730w/i.test(name)
}

function rememberDevice(list: BlePrinterDevice[], device: unknown, rssi?: number) {
  const name = String(javaCall(device, 'getName') || '').trim()
  const address = String(javaCall(device, 'getAddress') || '').trim()
  if (!name || !address || name.includes('未知'))
    return
  if (list.some(item => item.address === address))
    return
  list.push({ name, address, rssi })
}

function readBondedDevices(adapter: unknown) {
  const devices: BlePrinterDevice[] = []
  const paired = javaCall(adapter, 'getBondedDevices')
  if (!paired)
    return devices
  const iterator = javaCall(paired, 'iterator')
  while (javaCall(iterator, 'hasNext'))
    rememberDevice(devices, javaCall(iterator, 'next'))
  return devices
}

function sortDevices(devices: BlePrinterDevice[]) {
  return [...devices].sort((left, right) => {
    const rank = Number(isPreferredPrinterName(right.name)) - Number(isPreferredPrinterName(left.name))
    if (rank)
      return rank
    return left.name.localeCompare(right.name, 'zh-CN')
  })
}

function unregisterDiscovery() {
  if (!discoveryReceiver)
    return
  try {
    javaCall(plus.android.runtimeMainActivity(), 'unregisterReceiver', discoveryReceiver)
  }
  catch {
    // ignore
  }
  discoveryReceiver = null
}

async function discoverDevices(adapter: unknown, found: BlePrinterDevice[]) {
  const state = { finished: false }
  unregisterDiscovery()
  const main = plus.android.runtimeMainActivity()
  const IntentFilter = plus.android.importClass('android.content.IntentFilter') as unknown as new () => unknown
  const filter = new IntentFilter()
  javaCall(filter, 'addAction', 'android.bluetooth.device.action.FOUND')
  javaCall(filter, 'addAction', 'android.bluetooth.adapter.action.DISCOVERY_FINISHED')
  const receiver = plus.android.implements('android.content.BroadcastReceiver', {
    onReceive(_context: unknown, intent: unknown) {
      try {
        const action = String(javaCall(intent, 'getAction') || '')
        if (action === 'android.bluetooth.adapter.action.DISCOVERY_FINISHED') {
          state.finished = true
          return
        }
        if (action !== 'android.bluetooth.device.action.FOUND')
          return
        const device = javaCall(intent, 'getParcelableExtra', 'android.bluetooth.device.extra.DEVICE')
        if (!device)
          return
        let rssi: number | undefined
        try {
          const value = Number(javaCall(intent, 'getShortExtra', 'android.bluetooth.device.extra.RSSI', -127))
          if (Number.isFinite(value) && value !== -127)
            rssi = value
        }
        catch {
          rssi = undefined
        }
        rememberDevice(found, device, rssi)
      }
      catch (error) {
        logPrinter('读取扫描结果失败', error)
      }
    },
  })
  discoveryReceiver = receiver
  javaCall(main, 'registerReceiver', receiver, filter)
  try {
    javaCall(adapter, 'cancelDiscovery')
  }
  catch {
    // ignore
  }
  await sleep(250)
  state.finished = false
  const started = javaCall(adapter, 'startDiscovery')
  if (!started)
    return
  const deadline = Date.now() + DISCOVERY_TIMEOUT_MS
  while (!state.finished && Date.now() < deadline)
    await sleep(200)
}

function runInBackground(task: () => void, timeoutMs: number, timeoutMessage: string) {
  return new Promise<void>((resolve, reject) => {
    let settled = false
    const state = { done: false, error: '' }
    let poll: ReturnType<typeof setInterval> | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    const finish = () => {
      if (settled || !state.done)
        return
      settled = true
      if (poll)
        clearInterval(poll)
      if (timer)
        clearTimeout(timer)
      if (state.error) {
        reject(new Error(state.error))
        return
      }
      resolve()
    }
    try {
      const runnable = plus.android.implements('java.lang.Runnable', {
        run() {
          try {
            task()
            state.error = ''
          }
          catch (error) {
            state.error = readError(error) || '连接打印机失败'
          }
          finally {
            state.done = true
          }
        },
      })
      const Thread = plus.android.importClass('java.lang.Thread') as unknown as new (target: unknown) => unknown
      javaCall(new Thread(runnable), 'start')
    }
    catch (error) {
      reject(toPrinterError(error, '连接打印机失败'))
      return
    }
    poll = setInterval(finish, 150)
    timer = setTimeout(() => {
      if (settled)
        return
      settled = true
      if (poll)
        clearInterval(poll)
      reject(new Error(timeoutMessage))
    }, timeoutMs)
  })
}

function closeQuiet(target: unknown) {
  if (!target)
    return
  try {
    javaCall(target, 'close')
  }
  catch {
    // ignore
  }
}

function closeSocket() {
  closeQuiet(outputStream)
  closeQuiet(socket)
  outputStream = null
  socket = null
  connectedDevice = null
}

function createSocket(device: unknown, insecure: boolean) {
  const UUID = plus.android.importClass('java.util.UUID') as { fromString?: (value: string) => unknown }
  const spp = UUID.fromString?.(SPP_UUID)
  if (!spp)
    throw new Error('蓝牙串口初始化失败')
  const method = insecure ? 'createInsecureRfcommSocketToServiceRecord' : 'createRfcommSocketToServiceRecord'
  return javaCall(device, method, spp)
}

async function openSocket(device: unknown) {
  let lastError: unknown
  for (const insecure of [false, true]) {
    const next = createSocket(device, insecure)
    socket = next
    try {
      await runInBackground(
        () => {
          javaCall(next, 'connect')
        },
        CONNECT_TIMEOUT_MS,
        '连接打印机超时，请确认打印机已开机并靠近手持终端',
      )
      if (!javaCall(next, 'isConnected'))
        throw new Error('打印机连接尚未就绪')
      outputStream = javaCall(next, 'getOutputStream')
      if (!outputStream)
        throw new Error('打印机输出通道未打开')
      return
    }
    catch (error) {
      lastError = error
      closeQuiet(next)
      if (socket === next) {
        socket = null
        outputStream = null
      }
    }
  }
  throw toPrinterError(lastError, '连接打印机失败')
}

function trySetPin(device: unknown) {
  try {
    const JavaString = plus.android.importClass('java.lang.String') as unknown as new (value: string) => unknown
    const bytes = javaCall(new JavaString('0000'), 'getBytes')
    javaCall(device, 'setPin', bytes)
  }
  catch {
    // ignore
  }
}

async function ensureBonded(device: unknown) {
  const readState = () => Number(javaCall(device, 'getBondState') || 0)
  if (readState() === BOND_BONDED)
    return
  trySetPin(device)
  if (readState() === BOND_NONE)
    javaCall(device, 'createBond')
  const deadline = Date.now() + PAIR_TIMEOUT_MS
  while (Date.now() < deadline) {
    await sleep(400)
    if (readState() === BOND_BONDED)
      return
  }
  throw new Error('打印机配对超时。请到系统蓝牙中配对，配对码通常为 0000')
}

function encodeGbk(text: string) {
  const JavaString = plus.android.importClass('java.lang.String') as unknown as new (value: string) => unknown
  return javaCall(new JavaString(text), 'getBytes', 'GBK')
}

async function writeBytes(stream: unknown, bytes: unknown) {
  javaCall(stream, 'write', bytes)
  javaCall(stream, 'flush')
}

async function writeCommands(stream: unknown, command: string) {
  const lines = command.split('\r\n').filter(line => line.length > 0)
  let batch: string[] = []
  let batchLength = 0
  const flushBatch = async () => {
    if (!batch.length)
      return
    await writeBytes(stream, encodeGbk(`${batch.join('\r\n')}\r\n`))
    batch = []
    batchLength = 0
    await sleep(COMMAND_BATCH_GAP_MS)
  }
  for (const line of lines) {
    if (batchLength > 0 && batchLength + line.length + 2 > COMMAND_BATCH_CHARS)
      await flushBatch()
    batch.push(line)
    batchLength += line.length + 2
  }
  await flushBatch()
}

export function getBoundBlePrinterDevice(): BlePrinterDevice | null {
  try {
    const raw = uni.getStorageSync(BINDING_STORAGE_KEY)
    if (!raw)
      return null
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    const name = String(parsed?.name || '').trim()
    const address = String(parsed?.address || '').trim()
    if (!address)
      return null
    return { name, address }
  }
  catch {
    return null
  }
}

export function saveBoundBlePrinterDevice(device: BlePrinterDevice) {
  const name = String(device?.name || '').trim()
  const address = String(device?.address || '').trim()
  if (!address)
    return
  uni.setStorageSync(BINDING_STORAGE_KEY, JSON.stringify({ name, address }))
}

export function isBlePrinterConnected() {
  if (!socket)
    return false
  try {
    return !!javaCall(socket, 'isConnected')
  }
  catch {
    return false
  }
}

export function getConnectedBlePrinter() {
  return isBlePrinterConnected() ? connectedDevice : null
}

export async function disconnectBlePrinter() {
  closeSocket()
}

export async function searchBlePrinters() {
  await prepareBluetooth()
  const adapter = getAdapter()
  ensureBluetoothEnabled(adapter)
  const found = readBondedDevices(adapter)
  try {
    await discoverDevices(adapter, found)
  }
  catch (error) {
    logPrinter('蓝牙扫描失败，改用已配对设备', error)
  }
  finally {
    try {
      javaCall(adapter, 'cancelDiscovery')
    }
    catch {
      // ignore
    }
    unregisterDiscovery()
  }
  const devices = sortDevices(found)
  logPrinter(`搜索到 ${devices.length} 台设备`, devices.map(item => item.name))
  if (!devices.length)
    throw new Error('未发现打印机。请确认打印机已开机，或先在系统蓝牙中配对')
  return devices
}

async function connectBlePrinterInner(target: BlePrinterDevice) {
  const address = String(target.address || '').trim()
  const name = String(target.name || '').trim()
  if (!address)
    throw new Error('打印机地址为空')
  if (isBlePrinterConnected() && connectedDevice?.address === address)
    return
  closeSocket()
  await prepareBluetooth()
  const adapter = getAdapter()
  ensureBluetoothEnabled(adapter)
  try {
    javaCall(adapter, 'cancelDiscovery')
  }
  catch {
    // ignore
  }
  const device = javaCall(adapter, 'getRemoteDevice', address)
  await ensureBonded(device)
  await openSocket(device)
  const remoteName = String(javaCall(device, 'getName') || '').trim()
  connectedDevice = {
    name: remoteName || name || '蓝牙打印机',
    address,
  }
  saveBoundBlePrinterDevice(connectedDevice)
  logPrinter('已连接', connectedDevice)
}

export function connectBlePrinter(target: BlePrinterDevice) {
  const run = connectChain.then(() => connectBlePrinterInner(target))
  connectChain = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

async function printTsplCommandInner(command: string, options?: { travelMm?: number, speed?: number }) {
  if (!isBlePrinterConnected() || !outputStream)
    throw new Error('打印机未连接')
  if (!command.trim())
    return
  try {
    const speed = Math.max(Number(options?.speed) || 4, 1)
    const commandedMmPerSecond = speed * 25.4
    const safeMmPerSecond = Math.min(commandedMmPerSecond, 50.8)
    const travelMm = Number(options?.travelMm) || 80
    const waitMs = Math.ceil((travelMm / safeMmPerSecond) * 1000) + 400
    await writeCommands(outputStream, command)
    await sleep(waitMs)
  }
  catch (error) {
    closeSocket()
    throw toPrinterError(error, '打印数据发送失败，请确认打印机仍已开机')
  }
}

export function printTsplCommand(command: string, options?: { travelMm?: number, speed?: number }) {
  const run = printChain.then(() => printTsplCommandInner(command, options))
  printChain = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}
