import CryptoJS from 'crypto-js'
import { appConfig } from '@/config'

export interface EnowSignHeaders {
  'X-ENOW-APP-ID': string
  'X-ENOW-TIMESTAMP': string
  'X-ENOW-NONCE': string
  'X-ENOW-SIGN': string
}

/**
 * 将 query 参数序列化为与实际请求 queryString 一致的字符串。
 * 必须 encodeURIComponent：微信/浏览器会把中文等编码后再发出，
 * 服务端 request.getQueryString() 拿到的是编码后的值。
 */
export function serializeQueryParams(params?: Record<string, unknown> | string): string {
  if (!params)
    return ''
  if (typeof params === 'string')
    return params
  return Object.keys(params)
    .filter(key => params[key] !== undefined)
    .map((key) => {
      const value = params[key]
      const encodedKey = encodeURIComponent(key)
      const encodedValue = encodeURIComponent(value === null || value === undefined ? '' : String(value))
      return `${encodedKey}=${encodedValue}`
    })
    .join('&')
}

/**
 * 解析用于签名的 URI 路径。
 * baseURL 已含 /api，业务 url 为相对路径（如 /user/login）时，
 * 签名时需还原为完整 URI（/api/user/login）。
 */
export function resolveSignPath(url: string): string {
  let pathOnly = (url || '/').split('?')[0] || '/'
  // 兼容误传入完整 URL 的情况
  try {
    if (/^https?:\/\//i.test(pathOnly))
      pathOnly = new URL(pathOnly).pathname || '/'
  }
  catch {
    // keep pathOnly
  }
  // 去掉网关前缀，保证与后端 getRequestURI（/api/...）一致
  pathOnly = pathOnly.replace(/^\/(prod-api|dev-api|stage-api)(?=\/)/, '')
  const normalized = pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`
  if (normalized.startsWith('/api/') || normalized === '/api')
    return normalized
  return `/api${normalized}`
}

export function buildEnowSignHeaders(
  method: string,
  url: string,
  queryString = '',
  body = '',
): EnowSignHeaders {
  const timestamp = Math.floor(Date.now() / 1000).toString()
  const nonce = Math.random().toString(36).slice(2, 12)
  const signPath = resolveSignPath(url)
  const content = [method.toUpperCase(), signPath, queryString, timestamp, nonce, body].join('\n')
  const sign = CryptoJS.HmacSHA256(content, appConfig.appSecret).toString(CryptoJS.enc.Hex)
  return {
    'X-ENOW-APP-ID': appConfig.appId,
    'X-ENOW-TIMESTAMP': timestamp,
    'X-ENOW-NONCE': nonce,
    'X-ENOW-SIGN': sign,
  }
}

/** 验签失败的业务错误文案判断（与 EnowAppSignInterceptor 一致） */
export function isEnowSignErrorMessage(message?: string): boolean {
  if (!message)
    return false
  return message.includes('enow-app') && (message.includes('签名') || message.includes('验签'))
}
