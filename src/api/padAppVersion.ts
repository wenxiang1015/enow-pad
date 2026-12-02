import type { ApiResult } from '@/types/common/apiResult'
import type { PadAppVersionInfo } from '@/types/system/padAppVersion'
import { resolveAuthBaseUrl } from '@/utils/authBaseUrl'

/**
 * 拉取 Pad 版本配置（公开接口，无需登录）。
 * 接口在管理端根路径 /pad/app/version，不在 /api 前缀下，
 * 因此不能走带 /api 的 alova baseURL，否则会变成 /api/pad/app/version → 404。
 */
export function fetchPadAppVersion(): Promise<ApiResult<PadAppVersionInfo>> {
  const baseUrl = resolveAuthBaseUrl()
  if (!baseUrl)
    return Promise.reject(new Error('未配置 API 服务地址'))

  return new Promise((resolve, reject) => {
    uni.request({
      url: `${baseUrl}/pad/app/version`,
      method: 'GET',
      timeout: 10000,
      success: (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(`请求失败(${res.statusCode})`))
          return
        }
        resolve(res.data as ApiResult<PadAppVersionInfo>)
      },
      fail: (error) => {
        reject(new Error(error.errMsg || '网络请求失败'))
      },
    })
  })
}
