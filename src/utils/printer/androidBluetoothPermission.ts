function getAndroidSdkVersion() {
  // #ifdef APP-PLUS
  try {
    if (typeof plus === 'undefined' || !plus.android) {
      return 0
    }
    const BuildVersion = plus.android.importClass('android.os.Build$VERSION') as { SDK_INT?: number }
    return Number(BuildVersion.SDK_INT || 0)
  }
  catch {
    return 0
  }
  // #endif
  return 0
}

export function openAppSettings() {
  // #ifdef APP-PLUS
  try {
    if (typeof plus === 'undefined') {
      return
    }
    const platform = uni.getSystemInfoSync().platform
    if (platform === 'android' && plus.android) {
      const Intent = plus.android.importClass('android.content.Intent') as any
      const Settings = plus.android.importClass('android.provider.Settings') as any
      const Uri = plus.android.importClass('android.net.Uri') as any
      const mainActivity = plus.android.runtimeMainActivity()
      const intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
      const uri = Uri.fromParts('package', mainActivity.getPackageName(), null)
      intent.setData(uri)
      mainActivity.startActivity(intent)
      return
    }
    plus.runtime.openURL('app-settings:')
  }
  catch (error) {
    console.warn('openAppSettings failed', error)
  }
  // #endif
}

export function requestAndroidBluetoothPermission(): Promise<boolean> {
  const platform = uni.getSystemInfoSync().platform
  if (platform !== 'android') {
    return Promise.resolve(true)
  }

  return new Promise((resolve, reject) => {
    // #ifdef APP-PLUS
    if (typeof plus === 'undefined' || !plus.android?.requestPermissions) {
      resolve(true)
      return
    }
    const permissions = [
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
    ]
    if (getAndroidSdkVersion() >= 31) {
      permissions.push(
        'android.permission.BLUETOOTH_SCAN',
        'android.permission.BLUETOOTH_CONNECT',
      )
    }
    plus.android.requestPermissions(
      permissions,
      (result) => {
        if (result.deniedAlways?.length || result.deniedPresent?.length) {
          reject(new Error('蓝牙或定位权限被拒绝，请在系统设置中开启'))
          return
        }
        resolve(true)
      },
      () => {
        reject(new Error('申请权限请求失败'))
      },
    )
    // #else
    resolve(true)
    // #endif
  })
}

/**
 * App 端蓝牙搜索前置：Android 运行时权限。
 * 小程序走 scope 授权；H5 不需要额外处理。
 */
export async function ensureBluetoothScanReady(): Promise<boolean> {
  // #ifdef APP-PLUS
  try {
    await requestAndroidBluetoothPermission()
    return true
  }
  catch (error) {
    const message = error instanceof Error ? error.message : '蓝牙权限未开启'
    await new Promise<void>((resolve) => {
      uni.showModal({
        title: '无法搜索蓝牙',
        content: `${message}。请确认已开启定位服务，并在应用权限中允许蓝牙和定位。`,
        confirmText: '去设置',
        cancelText: '取消',
        success: (res) => {
          if (res.confirm) {
            openAppSettings()
          }
          resolve()
        },
        fail: () => resolve(),
      })
    })
    return false
  }
  // #endif

  // #ifdef MP-WEIXIN
  try {
    const setting = await uni.getSetting()
    if (!setting.authSetting['scope.bluetooth']) {
      await uni.authorize({ scope: 'scope.bluetooth' })
    }
    if (!setting.authSetting['scope.userLocation']) {
      await uni.authorize({ scope: 'scope.userLocation' })
    }
    await new Promise<void>((resolve) => {
      uni.getLocation({
        type: 'gcj02',
        success: () => resolve(),
        fail: () => resolve(),
      })
    })
    return true
  }
  catch {
    uni.showModal({
      title: '无法搜索蓝牙',
      content: '连接打印机需要蓝牙和定位权限。',
      confirmText: '去设置',
      success: (res) => {
        if (res.confirm) {
          uni.openSetting({})
        }
      },
    })
    return false
  }
  // #endif

  return true
}
