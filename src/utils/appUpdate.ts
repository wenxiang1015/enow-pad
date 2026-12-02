import type {
  AppUpdateCheckResult,
  AppUpdateMode,
  LocalAppVersion,
  PadAppVersionInfo,
} from '@/types/system/padAppVersion'
import { fetchPadAppVersion } from '@/api/padAppVersion'

const SOFT_SKIP_KEY = 'pad_update_skip_code'

export function getLocalAppVersion(): Promise<LocalAppVersion> {
  return new Promise((resolve) => {
    // #ifdef APP-PLUS
    try {
      plus.runtime.getProperty(plus.runtime.appid || '', (info) => {
        resolve({
          versionName: String(info?.version || '1.0.0'),
          versionCode: Number(info?.versionCode || 0),
        })
      })
      return
    }
    catch {
      // fall through
    }
    // #endif

    const sys = uni.getSystemInfoSync() as UniApp.GetSystemInfoResult & {
      appVersion?: string
      appVersionCode?: string | number
      appWgtVersion?: string
    }
    resolve({
      versionName: String(sys.appVersion || sys.appWgtVersion || '1.0.0'),
      versionCode: Number(sys.appVersionCode || 0),
    })
  })
}

export function resolveUpdateMode(
  localCode: number,
  remote: PadAppVersionInfo,
): AppUpdateMode {
  if (!remote?.enabled)
    return 'none'

  const latest = Number(remote.versionCode || 0)
  const minCode = Number(remote.minVersionCode ?? remote.versionCode ?? 0)

  if (localCode < minCode)
    return 'force'
  if (localCode < latest)
    return 'optional'
  return 'none'
}

export async function checkAppUpdate(): Promise<AppUpdateCheckResult> {
  const local = await getLocalAppVersion()
  let remote: PadAppVersionInfo = {
    enabled: false,
    versionName: local.versionName,
    versionCode: local.versionCode,
    minVersionCode: local.versionCode,
    downloadUrl: '',
    updateLog: '',
  }

  try {
    const res = await fetchPadAppVersion()
    if (res?.code === 200 && res.data)
      remote = { ...remote, ...res.data }
  }
  catch {
    // network error: do not block app
  }

  return {
    mode: resolveUpdateMode(local.versionCode, remote),
    local,
    remote,
  }
}

export function shouldSkipOptionalUpdate(latestCode: number): boolean {
  try {
    const skipped = Number(uni.getStorageSync(SOFT_SKIP_KEY) || 0)
    return skipped === latestCode
  }
  catch {
    return false
  }
}

export function markOptionalUpdateSkipped(latestCode: number) {
  try {
    uni.setStorageSync(SOFT_SKIP_KEY, latestCode)
  }
  catch {
    // ignore
  }
}

export function clearOptionalUpdateSkip() {
  try {
    uni.removeStorageSync(SOFT_SKIP_KEY)
  }
  catch {
    // ignore
  }
}

/** Open Android unknown-source install settings when needed */
export function ensureInstallPermission(): Promise<boolean> {
  return new Promise((resolve) => {
    // #ifdef APP-PLUS
    try {
      if (plus.os.name !== 'Android') {
        resolve(true)
        return
      }
      const Build = plus.android.importClass('android.os.Build') as { VERSION: { SDK_INT: number } }
      if (Build.VERSION.SDK_INT < 26) {
        resolve(true)
        return
      }
      const main = plus.android.runtimeMainActivity()
      const pkName = main.getPackageName()
      const packageManager = main.getPackageManager()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      plus.android.importClass(packageManager as any)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((packageManager as any).canRequestPackageInstalls()) {
        resolve(true)
        return
      }
      const Intent = plus.android.importClass('android.content.Intent')
      const Settings = plus.android.importClass('android.provider.Settings')
      const Uri = plus.android.importClass('android.net.Uri')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const intent = new (Intent as any)((Settings as any).ACTION_MANAGE_UNKNOWN_APP_SOURCES)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      intent.setData((Uri as any).parse(`package:${pkName}`))
      main.startActivity(intent)
      resolve(false)
    }
    catch {
      resolve(true)
    }
    // #endif
    // #ifndef APP-PLUS
    resolve(true)
    // #endif
  })
}

export function downloadApk(
  url: string,
  onProgress?: (percent: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!url) {
      reject(new Error('下载地址为空'))
      return
    }
    const task = uni.downloadFile({
      url,
      timeout: 600000,
      success: (res) => {
        if (res.statusCode === 200 && res.tempFilePath)
          resolve(res.tempFilePath)
        else
          reject(new Error(`下载失败(${res.statusCode})`))
      },
      fail: (err) => {
        reject(new Error(err.errMsg || '下载失败'))
      },
    })
    task.onProgressUpdate?.((e) => {
      onProgress?.(Number(e.progress || 0))
    })
  })
}

export function installApk(filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // #ifdef APP-PLUS
    plus.runtime.install(
      filePath,
      { force: true },
      () => resolve(),
      (err) => reject(new Error(err?.message || '安装失败')),
    )
    // #endif
    // #ifndef APP-PLUS
    reject(new Error('当前环境不支持安装 APK'))
    // #endif
  })
}

export function openDownloadUrl(url: string) {
  if (!url)
    return
  // #ifdef APP-PLUS
  plus.runtime.openURL(url)
  // #endif
  // #ifdef H5
  window.open(url, '_blank')
  // #endif
}
