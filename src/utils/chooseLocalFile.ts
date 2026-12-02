export interface LocalPickedFile {
  path: string
  name: string
  size: number
}

export interface ChooseLocalFileOptions {
  count?: number
  /** 后缀过滤，如 ['.pdf', '.doc', '.docx']；不传则不限制 */
  extension?: string[]
}

function isCancelError(err: unknown) {
  const msg = String((err as any)?.errMsg || (err as any)?.message || err || '')
  return /cancel|取消/i.test(msg)
}

/** H5：uni.chooseFile */
function chooseOnH5(options: ChooseLocalFileOptions): Promise<LocalPickedFile[]> {
  return new Promise((resolve, reject) => {
    uni.chooseFile({
      count: options.count ?? 9,
      type: 'all',
      extension: options.extension,
      success: (res) => {
        const files = (res.tempFiles || []).map((file: any, index: number) => ({
          path: String(file.path || res.tempFilePaths?.[index] || ''),
          name: String(file.name || `file-${index + 1}`),
          size: Number(file.size || 0),
        })).filter(item => !!item.path)
        resolve(files)
      },
      fail: reject,
    })
  })
}

/** 微信小程序：从聊天记录选文件 */
function chooseOnMpWeixin(options: ChooseLocalFileOptions): Promise<LocalPickedFile[]> {
  return new Promise((resolve, reject) => {
    uni.chooseMessageFile({
      count: options.count ?? 9,
      type: 'file',
      extension: options.extension,
      success: (res) => {
        const files = (res.tempFiles || []).map((file: any, index: number) => ({
          path: String(file.path || ''),
          name: String(file.name || `file-${index + 1}`),
          size: Number(file.size || 0),
        })).filter(item => !!item.path)
        resolve(files)
      },
      fail: reject,
    })
  })
}

function getAndroidDisplayName(uri: any, main: any): string {
  try {
    plus.android.importClass(uri)
    if (String(uri.getScheme?.() || '') === 'content') {
      const cursor = main.getContentResolver().query(uri, null, null, null, null)
      if (cursor) {
        plus.android.importClass(cursor)
        if (cursor.moveToFirst()) {
          const OpenableColumns = plus.android.importClass('android.provider.OpenableColumns') as any
          const nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          const sizeIndex = cursor.getColumnIndex(OpenableColumns.SIZE)
          const name = nameIndex >= 0 ? cursor.getString(nameIndex) : ''
          cursor.close()
          if (name)
            return String(name)
          void sizeIndex
        }
        else {
          cursor.close()
        }
      }
    }
    const segment = uri.getLastPathSegment?.()
    if (segment)
      return String(segment)
  }
  catch {
    // ignore
  }
  return `file-${Date.now()}`
}

function getAndroidSize(uri: any, main: any): number {
  try {
    const cursor = main.getContentResolver().query(uri, null, null, null, null)
    if (cursor) {
      plus.android.importClass(cursor)
      if (cursor.moveToFirst()) {
        const OpenableColumns = plus.android.importClass('android.provider.OpenableColumns') as any
        const sizeIndex = cursor.getColumnIndex(OpenableColumns.SIZE)
        const size = sizeIndex >= 0 ? Number(cursor.getLong(sizeIndex) || 0) : 0
        cursor.close()
        return size
      }
      cursor.close()
    }
  }
  catch {
    // ignore
  }
  return 0
}

/** 将 content:// 复制到应用临时目录，供 uni.uploadFile 使用 */
function copyAndroidUriToTemp(uri: any, fileName: string, main: any): string {
  const resolver = main.getContentResolver()
  plus.android.importClass(resolver)
  const inputStream = resolver.openInputStream(uri)
  if (!inputStream)
    throw new Error('无法读取所选文件')

  plus.android.importClass(inputStream)
  const File = plus.android.importClass('java.io.File') as any
  const FileOutputStream = plus.android.importClass('java.io.FileOutputStream') as any
  const BufferedInputStream = plus.android.importClass('java.io.BufferedInputStream') as any
  const BufferedOutputStream = plus.android.importClass('java.io.BufferedOutputStream') as any

  const baseDirPath = plus.io.convertLocalFileSystemURL('_doc')
  const dir = new File(`${baseDirPath}/upload_temp`)
  if (!dir.exists())
    dir.mkdirs()

  const safeName = String(fileName || `file-${Date.now()}`).replace(/[\\/:*?"<>|]/g, '_')
  const dest = new File(dir, `${Date.now()}_${safeName}`)
  const bis = new BufferedInputStream(inputStream)
  const bos = new BufferedOutputStream(new FileOutputStream(dest))
  const Byte = plus.android.importClass('java.lang.Byte') as any
  const ReflectArray = plus.android.importClass('java.lang.reflect.Array') as any
  const buffer = ReflectArray.newInstance(Byte.TYPE, 8192)
  try {
    let read = bis.read(buffer)
    while (read > 0) {
      bos.write(buffer, 0, read)
      read = bis.read(buffer)
    }
    bos.flush()
  }
  finally {
    try { bos.close() }
    catch { /* ignore */ }
    try { bis.close() }
    catch { /* ignore */ }
    try { inputStream.close() }
    catch { /* ignore */ }
  }

  return `file://${dest.getAbsolutePath()}`
}

function chooseOnAndroidApp(options: ChooseLocalFileOptions): Promise<LocalPickedFile[]> {
  return new Promise((resolve, reject) => {
    try {
      const main = plus.android.runtimeMainActivity() as any
      const Intent = plus.android.importClass('android.content.Intent') as any
      const Activity = plus.android.importClass('android.app.Activity') as any
      const intent = new Intent(Intent.ACTION_GET_CONTENT)
      intent.addCategory(Intent.CATEGORY_OPENABLE)

      const extensions = (options.extension || [])
        .map(ext => String(ext || '').trim().toLowerCase())
        .filter(Boolean)
        .map(ext => (ext.startsWith('.') ? ext : `.${ext}`))

      if (extensions.length === 1 && ['.pdf'].includes(extensions[0]))
        intent.setType('application/pdf')
      else
        intent.setType('*/*')

      const allowMultiple = (options.count ?? 1) > 1
      if (allowMultiple)
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)

      const REQUEST_CODE = 91088
      const previous = main.onActivityResult
      main.onActivityResult = (requestCode: number, resultCode: number, data: any) => {
        try {
          if (typeof previous === 'function')
            previous.call(main, requestCode, resultCode, data)
        }
        catch {
          // ignore previous handler errors
        }

        if (requestCode !== REQUEST_CODE)
          return

        main.onActivityResult = previous

        if (resultCode !== Activity.RESULT_OK || !data) {
          reject(new Error('cancel'))
          return
        }

        try {
          const uris: any[] = []
          const clipData = data.getClipData?.()
          if (clipData) {
            plus.android.importClass(clipData)
            const total = Math.min(Number(clipData.getItemCount?.() || 0), options.count ?? 9)
            for (let i = 0; i < total; i++) {
              const item = clipData.getItemAt(i)
              plus.android.importClass(item)
              const uri = item.getUri()
              if (uri)
                uris.push(uri)
            }
          }
          else {
            const uri = data.getData?.()
            if (uri)
              uris.push(uri)
          }

          if (!uris.length) {
            reject(new Error('未选择文件'))
            return
          }

          const files = uris.map((uri) => {
            const name = getAndroidDisplayName(uri, main)
            const size = getAndroidSize(uri, main)
            const path = copyAndroidUriToTemp(uri, name, main)
            return { path, name, size }
          })
          resolve(files)
        }
        catch (error) {
          reject(error)
        }
      }

      main.startActivityForResult(intent, REQUEST_CODE)
    }
    catch (error) {
      reject(error)
    }
  })
}

/**
 * 跨端选择本地文件（非仅图片）。
 * - H5: uni.chooseFile
 * - 微信小程序: uni.chooseMessageFile
 * - App-Android: Native.js 系统文件选择
 */
export async function chooseLocalFiles(options: ChooseLocalFileOptions = {}): Promise<LocalPickedFile[]> {
  // #ifdef H5
  return chooseOnH5(options)
  // #endif

  // #ifdef MP-WEIXIN
  return chooseOnMpWeixin(options)
  // #endif

  // #ifdef APP-PLUS
  const platform = uni.getSystemInfoSync().platform
  if (platform === 'android')
    return chooseOnAndroidApp(options)
  throw new Error('当前 iOS App 暂不支持选择报告文件，请使用 Android 或 H5')
  // #endif

  throw new Error('当前平台不支持选择文件')
}

export function isChooseLocalFileCanceled(err: unknown) {
  return isCancelError(err)
}
