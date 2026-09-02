import CryptoJS from 'crypto-js'
import { appConfig } from '@/config'

export interface EnowSignHeaders {
  'X-ENOW-APP-ID': string
  'X-ENOW-TIMESTAMP': string
  'X-ENOW-NONCE': string
  'X-ENOW-SIGN': string
}

/**
 * 与 alova buildCompletedURL / luch-request buildURL 对齐的 param 编码。
 * 完整 encode 后再还原 @ : $ , [ ]，空格用 +，避免 lotCode 含冒号时签串与线上 query 不一致。
 */
function encodeParam(val: string): string {
  return encodeURIComponent(val)
    .replace(/%40/g, '@')
    .replace(/%3A/gi, ':')
    .replace(/%24/g, '$')
    .replace(/%2C/gi, ',')
    .replace(/%20/g, '+')
    .replace(/%5B/gi, '[')
    .replace(/%5D/gi, ']')
}

function appendSerializedParam(parts: string[], val: unknown, key: string) {
  if (val === null || val === undefined)
    return

  const values = Array.isArray(val) ? val : [val]
  const paramKey = Array.isArray(val) ? `${key}[]` : key

  values.forEach((item) => {
    let encodedValue: string
    if (item instanceof Date)
      encodedValue = item.toISOString()
    else if (typeof item === 'object')
      encodedValue = JSON.stringify(item)
    else
      encodedValue = String(item)
    parts.push(`${encodeParam(paramKey)}=${encodeParam(encodedValue)}`)
  })
}

/**
 * 将 query 参数序列化为与实际请求 queryString 一致的字符串。
 * 中文等会编码；冒号等与浏览器/uni 发出的形态保持一致，供服务端 getQueryString() 验签。
 */
export function serializeQueryParams(params?: Record<string, unknown> | string): string {
  if (!params)
    return ''
  if (typeof params === 'string')
    return params

  const parts: string[] = []
  Object.keys(params).forEach((key) => {
    appendSerializedParam(parts, params[key], key)
  })
  return parts.join('&')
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
