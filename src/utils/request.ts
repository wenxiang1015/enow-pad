import type { RequestBody } from 'alova'
import { alovaInstance } from '@/api/core/instance'
import { handleUnauthorizedSession } from '@/utils/authSession'
import { buildEnowSignHeaders, isEnowSignErrorMessage, resolveSignPath } from '@/utils/sign'

/** Optional settings aligned with enow-app luch-request usage */
export interface HttpExtraConfig {
  headers?: Record<string, string>
  /** When true, skips uni.showLoading / uni.hideLoading */
  skipLoading?: boolean
  timeout?: number
}

export interface UploadExtraConfig extends HttpExtraConfig {
  /** Additional form fields sent with the upload request */
  formData?: Record<string, string | number | boolean>
}

function applyAuth(headers: Record<string, string>) {
  try {
    const authStr = uni.getStorageSync('auth')
    if (!authStr)
      return
    const auth = typeof authStr === 'string' ? JSON.parse(authStr as string) : authStr
    if (auth?.token)
      headers.Authorization = `EnowRequestBearer ${auth.token}`
    if (auth?.wxToken)
      headers.WxAuth = `WxBearer ${auth.wxToken}`
  }
  catch {
    // ignore invalid storage
  }
}

function buildHeaders(extra?: HttpExtraConfig, signUrl?: string) {
  const headers: Record<string, string> = { ...extra?.headers }
  applyAuth(headers)
  // upload 走 uni.uploadFile，需单独补签名（body 按 multipart 为空）
  if (signUrl) {
    Object.assign(headers, buildEnowSignHeaders('POST', signUrl, '', ''))
  }
  return headers
}

/** 并发请求共用一个 loading；强制清掉残留遮罩（蓝牙页中断返回时常见） */
let loadingCount = 0

export function forceHideLoading() {
  loadingCount = 0
  try {
    uni.hideLoading()
  }
  catch {
    // ignore
  }
}

async function withLoading<T>(skipLoading: boolean | undefined, run: () => Promise<T>): Promise<T> {
  if (!skipLoading) {
    if (loadingCount === 0) {
      try {
        await uni.showLoading({ title: '加载中...', mask: true })
      }
      catch {
        // ignore showLoading race on App
      }
    }
    loadingCount++
  }
  try {
    return await run()
  }
  finally {
    if (!skipLoading) {
      loadingCount = Math.max(0, loadingCount - 1)
      if (loadingCount === 0) {
        try {
          uni.hideLoading()
        }
        catch {
          // ignore
        }
      }
    }
  }
}

function baseConfig(extra?: HttpExtraConfig) {
  const cfg: { headers: Record<string, string>, timeout?: number } = {
    headers: buildHeaders(extra),
  }
  if (extra?.timeout !== undefined)
    cfg.timeout = extra.timeout
  return cfg
}

function asBody(data: unknown): RequestBody | undefined {
  return data as RequestBody | undefined
}

/**
 * Thin HTTP helper around Alova (same import style as enow-app: `import http from '@/utils/request'`).
 */
export const http = {
  get<T = unknown>(url: string, params?: Record<string, unknown>, extra?: HttpExtraConfig): Promise<T> {
    return withLoading(extra?.skipLoading, async () => {
      const method = alovaInstance.Get<T>(url, {
        params: params ?? {},
        ...baseConfig(extra),
      })
      return method.send() as Promise<T>
    })
  },

  post<T = unknown>(url: string, data?: unknown, extra?: HttpExtraConfig): Promise<T> {
    return withLoading(extra?.skipLoading, async () => {
      const method = alovaInstance.Post<T>(url, asBody(data), {
        ...baseConfig(extra),
      })
      return method.send() as Promise<T>
    })
  },

  put<T = unknown>(url: string, data?: unknown, extra?: HttpExtraConfig): Promise<T> {
    return withLoading(extra?.skipLoading, async () => {
      const method = alovaInstance.Put<T>(url, asBody(data), {
        ...baseConfig(extra),
      })
      return method.send() as Promise<T>
    })
  },

  patch<T = unknown>(url: string, data?: unknown, extra?: HttpExtraConfig): Promise<T> {
    return withLoading(extra?.skipLoading, async () => {
      const method = alovaInstance.Patch<T>(url, asBody(data), {
        ...baseConfig(extra),
      })
      return method.send() as Promise<T>
    })
  },

  delete<T = unknown>(url: string, params?: Record<string, unknown>, extra?: HttpExtraConfig): Promise<T> {
    return withLoading(extra?.skipLoading, async () => {
      const method = alovaInstance.Delete<T>(url, undefined, {
        params: params ?? {},
        ...baseConfig(extra),
      })
      return method.send() as Promise<T>
    })
  },

  upload<T = unknown>(url: string, filePath: string, name = 'file', extra?: UploadExtraConfig): Promise<T> {
    return withLoading(extra?.skipLoading, async () => {
      return await new Promise<T>((resolve, reject) => {
        // multipart 验签 body 固定为空；签名路径须为 /api/...，且不能手动带 Content-Type
        const signPath = resolveSignPath(url)
        const header: Record<string, string> = buildHeaders(extra, signPath)
        delete header['Content-Type']
        delete header['content-type']

        const formData = extra?.formData
        const hasFormData = !!formData && Object.keys(formData).length > 0

        const task = uni.uploadFile({
          url: `${import.meta.env.VITE_API_BASE_URL}${url.startsWith('/') ? url : `/${url}`}`,
          filePath,
          name,
          header,
          ...(hasFormData ? { formData } : {}),
          timeout: extra?.timeout ?? 30000,
          success: (res) => {
            try {
              if (res.statusCode === 401 || res.statusCode === 403) {
                handleUnauthorizedSession('登录已过期，请重新登录')
                reject(new Error('登录已过期，请重新登录'))
                return
              }
              const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
              const biz = data as { code?: number, msg?: string }
              if (biz && typeof biz.code === 'number' && biz.code === 401) {
                handleUnauthorizedSession(biz.msg || '登录已过期，请重新登录')
                reject(data)
                return
              }
              if (biz && typeof biz.code === 'number' && biz.code !== 200 && isEnowSignErrorMessage(biz.msg)) {
                uni.showModal({
                  title: '安全校验失败',
                  content: biz.msg || '请求签名校验失败',
                  showCancel: false,
                })
              }
              resolve(data as T)
            }
            catch {
              resolve(res.data as T)
            }
          },
          fail: reject,
        })

        task.onProgressUpdate(() => {
          // upload progress can be handled by caller if needed in the future
        })
      })
    })
  },
}

export default http
