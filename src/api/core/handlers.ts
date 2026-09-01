/*
 * @Author: weisheng
 * @Date: 2025-04-17 15:58:11
 * @LastEditTime: 2025-06-15 21:47:22
 * @LastEditors: weisheng
 * @Description: Alova response and error handlers
 * @FilePath: /wot-starter/src/api/core/handlers.ts
 */
import type { Method } from 'alova'
import router from '@/router'
import { useAuthStore } from '@/store/authStore'
import { isEnowSignErrorMessage } from '@/utils/sign'

// Custom error class for API errors
export class ApiError extends Error {
  code: number
  data?: any

  constructor(message: string, code: number, data?: any) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.data = data
  }
}

// Define a type for the expected API response structure
interface ApiResponse {
  code: number
  msg?: string
  data?: any
  success?: boolean
  total?: number
  more?: boolean
}

// Handle successful responses
export async function handleAlovaResponse(
  response: UniApp.RequestSuccessCallbackResult | UniApp.UploadFileSuccessCallbackResult | UniApp.DownloadSuccessData,
) {
  const globalToast = useGlobalToast()
  // Extract status code and data from UniApp response
  const { statusCode, data } = response as UniNamespace.RequestSuccessCallbackResult

  // 处理401/403错误（如果不是在handleAlovaResponse中处理的）
  if ((statusCode === 401 || statusCode === 403)) {
    useAuthStore().clearSession()
    globalToast.error({ msg: '登录已过期，请重新登录！', duration: 500 })
    const timer = setTimeout(() => {
      clearTimeout(timer)
      router.replaceAll({ name: 'login' })
    }, 500)

    throw new ApiError('登录已过期，请重新登录！', statusCode, data)
  }

  // Handle HTTP error status codes
  if (statusCode >= 400) {
    globalToast.error(`请求失败（${statusCode}）`)
    throw new ApiError(`请求失败（${statusCode}）`, statusCode, data)
  }

  // The data is already parsed by UniApp adapter
  const json = data as ApiResponse
  // Log response in development
  if (import.meta.env.MODE === 'development') {
    console.log('[Alova Response]', json)
  }

  // 验签失败（HTTP 仍可能为 200，业务 code 非 200）
  if (typeof json?.code === 'number' && json.code !== 200 && isEnowSignErrorMessage(json.msg)) {
    globalToast.error(json.msg || '请求签名校验失败')
    throw new ApiError(json.msg || '请求签名校验失败', json.code, json)
  }

  // Return data for successful responses
  return json
}

function getRequestErrorMessage(error: any): string {
  const msg = String(error?.message ?? error?.errMsg ?? '')
  const lower = msg.toLowerCase()
  if (msg.includes('timeout') || msg.includes('超时'))
    return '请求超时，请检查平板网络或服务器地址是否可达'
  if (lower.includes('cors') || lower.includes('access-control'))
    return '跨域限制（H5 调试需配置代理或后端 CORS）'
  if (msg.includes('request:fail'))
    return '网络异常，请确认平板与服务器在同一网络且服务已启动'
  if (lower.includes('failed to fetch') || lower.includes('load failed'))
    return '网络异常，请检查网络连接'
  return msg ? `请求失败：${msg.slice(0, 80)}` : '请求失败'
}

// Handle request errors
export function handleAlovaError(error: any, method: Method) {
  const globalToast = useGlobalToast()
  // Log error in development
  if (import.meta.env.MODE === 'development') {
    console.error('[Alova Error]', error, method)
  }

  // 处理401/403错误（如果不是在handleAlovaResponse中处理的）
  if (error instanceof ApiError && (error.code === 401 || error.code === 403)) {
    useAuthStore().clearSession()
    globalToast.error({ msg: '登录已过期，请重新登录！', duration: 500 })
    const timer = setTimeout(() => {
      clearTimeout(timer)
      router.replaceAll({ name: 'login' })
    }, 500)
    throw new ApiError('登录已过期，请重新登录！', error.code, error.data)
  }

  // Handle different types of errors
  if (error.name === 'NetworkError') {
    globalToast.error('网络错误，请检查您的网络连接')
  }
  else if (error.name === 'TimeoutError') {
    globalToast.error('请求超时，请重试')
  }
  else if (error instanceof ApiError) {
    globalToast.error(error.message || '请求失败')
  }
  else {
    globalToast.error(getRequestErrorMessage(error))
  }

  throw error
}
