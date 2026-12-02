import type { AppUpdateMode, LocalAppVersion, PadAppVersionInfo } from '@/types/system/padAppVersion'
import {
  checkAppUpdate,
  downloadApk,
  ensureInstallPermission,
  installApk,
  markOptionalUpdateSkipped,
  openDownloadUrl,
  shouldSkipOptionalUpdate,
} from '@/utils/appUpdate'

const visible = ref(false)
const force = ref(false)
const downloading = ref(false)
const installing = ref(false)
const progress = ref(0)
const errorMsg = ref('')
const localVersion = ref<LocalAppVersion>({ versionName: '', versionCode: 0 })
const remoteVersion = ref<PadAppVersionInfo>({})
const apkPath = ref('')
let checking = false
/** App.ku 内组件每页会 remount，自动检查只跑一次 */
let autoChecked = false
let backButtonHandler: (() => void) | null = null

function bindBackBlock(enable: boolean) {
  // #ifdef APP-PLUS
  if (enable) {
    if (backButtonHandler)
      return
    backButtonHandler = () => {
      // swallow back while forced update is showing
    }
    plus.key.addEventListener('backbutton', backButtonHandler)
  }
  else if (backButtonHandler) {
    plus.key.removeEventListener('backbutton', backButtonHandler)
    backButtonHandler = null
  }
  // #endif
}

function openPopup(mode: AppUpdateMode, local: LocalAppVersion, remote: PadAppVersionInfo) {
  if (mode === 'none')
    return
  localVersion.value = local
  remoteVersion.value = remote
  force.value = mode === 'force'
  errorMsg.value = ''
  progress.value = 0
  apkPath.value = ''
  downloading.value = false
  installing.value = false
  visible.value = true
  bindBackBlock(mode === 'force')
}

function closePopup() {
  if (force.value) {
    visible.value = true
    return
  }
  visible.value = false
  bindBackBlock(false)
  const latest = Number(remoteVersion.value.versionCode || 0)
  if (latest > 0)
    markOptionalUpdateSkipped(latest)
}

watch(visible, (val) => {
  if (!val && force.value)
    visible.value = true
})

async function runCheck(options: { manual?: boolean } = {}) {
  if (checking)
    return
  if (!options.manual && autoChecked)
    return
  checking = true
  if (!options.manual)
    autoChecked = true
  try {
    const result = await checkAppUpdate()
    if (result.mode === 'none') {
      if (options.manual)
        uni.showToast({ title: '已是最新版本', icon: 'none' })
      return
    }
    if (
      result.mode === 'optional'
      && !options.manual
      && shouldSkipOptionalUpdate(Number(result.remote.versionCode || 0))
    ) {
      return
    }
    openPopup(result.mode, result.local, result.remote)
  }
  finally {
    checking = false
  }
}

async function startDownload() {
  const url = String(remoteVersion.value.downloadUrl || '').trim()
  if (!url) {
    errorMsg.value = '未配置下载地址，请联系管理员'
    return
  }

  // #ifndef APP-PLUS
  openDownloadUrl(url)
  return
  // #endif

  // #ifdef APP-PLUS
  const allowed = await ensureInstallPermission()
  if (!allowed) {
    errorMsg.value = '请先允许安装未知应用，然后返回继续更新'
    return
  }

  downloading.value = true
  installing.value = false
  errorMsg.value = ''
  progress.value = 0
  apkPath.value = ''
  try {
    const path = await downloadApk(url, (percent) => {
      progress.value = percent
    })
    apkPath.value = path
    progress.value = 100
    await startInstall()
  }
  catch (error) {
    errorMsg.value = error instanceof Error ? error.message : '下载失败'
  }
  finally {
    downloading.value = false
  }
  // #endif
}

async function startInstall() {
  if (!apkPath.value) {
    errorMsg.value = '安装包不存在，请重新下载'
    return
  }
  installing.value = true
  errorMsg.value = ''
  try {
    const allowed = await ensureInstallPermission()
    if (!allowed) {
      errorMsg.value = '请先允许安装未知应用，然后点击安装'
      return
    }
    await installApk(apkPath.value)
  }
  catch (error) {
    errorMsg.value = error instanceof Error ? error.message : '安装失败'
  }
  finally {
    installing.value = false
  }
}

export function useAppUpdate() {
  return {
    visible,
    force,
    downloading,
    installing,
    progress,
    errorMsg,
    localVersion,
    remoteVersion,
    apkPath,
    checkUpdate: runCheck,
    closePopup,
    startDownload,
    startInstall,
  }
}
