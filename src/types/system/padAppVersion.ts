/** Server Pad App version config */
export interface PadAppVersionInfo {
  enabled?: boolean
  versionName?: string
  versionCode?: number
  /** Force update when local versionCode is below this */
  minVersionCode?: number
  downloadUrl?: string
  updateLog?: string
}

export type AppUpdateMode = 'none' | 'optional' | 'force'

export interface LocalAppVersion {
  versionName: string
  versionCode: number
}

export interface AppUpdateCheckResult {
  mode: AppUpdateMode
  local: LocalAppVersion
  remote: PadAppVersionInfo
}
