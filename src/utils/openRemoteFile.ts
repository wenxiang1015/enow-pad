/**
 * 打开远程文件（PDF 等）。不依赖额外 npm 包。
 * - H5：浏览器新窗口打开
 * - App：先下载再 uni.openDocument
 */
export function openRemoteFile(url: string): Promise<void> {
  const fileUrl = String(url || '').trim()
  if (!fileUrl)
    return Promise.reject(new Error('文件地址为空'))

  // #ifdef H5
  if (typeof window !== 'undefined') {
    window.open(fileUrl, '_blank')
    return Promise.resolve()
  }
  // #endif

  return new Promise((resolve, reject) => {
    uni.downloadFile({
      url: fileUrl,
      success: (downloadRes) => {
        if (downloadRes.statusCode !== 200 || !downloadRes.tempFilePath) {
          reject(new Error('文件下载失败'))
          return
        }
        uni.openDocument({
          filePath: downloadRes.tempFilePath,
          showMenu: true,
          success: () => resolve(),
          fail: (err) => reject(err || new Error('打开文件失败')),
        })
      },
      fail: (err) => reject(err || new Error('文件下载失败')),
    })
  })
}
