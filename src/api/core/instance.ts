import AdapterUniapp from '@alova/adapter-uniapp'
import { createAlova } from 'alova'
import vueHook from 'alova/vue'
import { buildEnowSignHeaders, serializeQueryParams } from '@/utils/sign'
import mockAdapter from '../mock/mockAdapter'
import { handleAlovaError, handleAlovaResponse } from './handlers'

/** JSON body for signing; multipart uploads use empty body */
function resolveSignBody(method: { type: string, data?: unknown, config: { headers?: Record<string, string>, requestType?: string } }): string {
  const httpMethod = method.type.toUpperCase()
  if (httpMethod === 'GET' || httpMethod === 'HEAD')
    return ''
  if (method.config.requestType === 'upload')
    return ''
  const contentType = String(method.config.headers?.['Content-Type'] || method.config.headers?.['content-type'] || '')
  if (contentType.includes('multipart/form-data'))
    return ''
  if (method.data === undefined || method.data === null)
    return ''
  if (typeof method.data === 'string')
    return method.data
  return JSON.stringify(method.data)
}

function applyAuthHeaders(headers: Record<string, string>) {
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

function applySignHeaders(method: { type: string, url: string, data?: unknown, config: { params?: Record<string, unknown> | string, headers: Record<string, string>, requestType?: string } }) {
  const queryString = serializeQueryParams(method.config.params)
  const body = resolveSignBody(method)
  const signHeaders = buildEnowSignHeaders(method.type, method.url, queryString, body)
  Object.assign(method.config.headers, signHeaders)
}

export const alovaInstance = createAlova({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  ...AdapterUniapp({
    mockRequest: mockAdapter,
  }),
  statesHook: vueHook,
  beforeRequest: (method) => {
    // Add content type for POST/PUT/PATCH requests
    if (['POST', 'PUT', 'PATCH'].includes(method.type)) {
      method.config.headers['Content-Type'] = 'application/json'
    }

    // 预序列化 query，保证线上 query 与签名串一致
    // （alova 默认 `${key}=${value}` 不编码，会与 encodeURIComponent 签串冲突，如 lotCode 含冒号）
    if (CommonUtil.isObj(method.config.params)) {
      if (method.type === 'GET')
        method.config.params._t = Date.now()
      method.config.params = serializeQueryParams(method.config.params)
    }

    // 与 enow-app 共用验签（须在 params/_t、Content-Type 就绪后计算）
    applyAuthHeaders(method.config.headers)
    applySignHeaders(method)

    // Log request in development
    if (import.meta.env.MODE === 'development') {
      console.log(`[Alova Request] ${method.type} ${method.url}`, method.data || method.config.params)
      console.log(`[API Base URL] ${import.meta.env.VITE_API_BASE_URL}`)
      console.log(`[Environment] ${import.meta.env.VITE_ENV_NAME}`)
    }
  },

  // Response handlers
  responded: {
    // Success handler
    onSuccess: handleAlovaResponse,

    // Error handler
    onError: handleAlovaError,

    // Complete handler - runs after success or error
    onComplete: async () => {
      // Any cleanup or logging can be done here
    },
  },

  // We'll use the middleware in the hooks
  // middleware is not directly supported in createAlova options

  // 默认超时 30s（登录等可在单次请求里覆盖为更短）
  timeout: 30000,
  // 设置为null即可全局关闭全部请求缓存
  cacheFor: null,
  // App WebView 对 console.groupCollapsed 等支持不完整，关闭命中缓存日志避免干扰
  cacheLogger: null,
})

export default alovaInstance
