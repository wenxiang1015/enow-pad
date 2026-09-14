import type { AuthUser } from '@/store/authStore'
import type { CaptchaImage } from '@/types/system/auth'
import { resolveAuthBaseUrl } from '@/utils/authBaseUrl'

export interface LoginForm {
  username: string
  password: string
  code?: string
  uuid?: string
  loginType?: string
}

export interface LoginResponse {
  code?: number
  msg?: string
  token?: string
}

export interface GetInfoResponse {
  code?: number
  msg?: string
  user?: AuthUser
  roles?: string[]
  permissions?: string[]
}

interface CaptchaImageResponse extends Partial<CaptchaImage> {
  code?: number
  msg?: string
  data?: CaptchaImage
}

interface AuthRequestOptions {
  url: string
  method?: 'GET' | 'POST'
  data?: Record<string, unknown>
  token?: string
  timeout?: number
}

async function authRequest<T>(options: AuthRequestOptions): Promise<T> {
  const baseUrl = resolveAuthBaseUrl()
  if (!baseUrl) {
    throw new Error('未配置 API 服务地址')
  }

  const path = options.url.startsWith('/') ? options.url : `/${options.url}`
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (options.token) {
    headers.Authorization = `EnowRequestBearer ${options.token}`
  }

  return await new Promise<T>((resolve, reject) => {
    uni.request({
      url: `${baseUrl}${path}`,
      method: options.method || 'GET',
      data: options.method === 'GET' ? undefined : options.data,
      header: headers,
      timeout: options.timeout ?? 20000,
      success: (res) => {
        const data = res.data as T & { code?: number, msg?: string }
        if (res.statusCode === 401) {
          reject(new Error('登录状态已过期，请重新登录'))
          return
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(data?.msg || `请求失败(${res.statusCode})`))
          return
        }
        if (typeof data?.code === 'number' && data.code !== 200) {
          reject(new Error(data.msg || '请求失败'))
          return
        }
        resolve(data)
      },
      fail: (error) => {
        reject(new Error(error.errMsg || '网络请求失败'))
      },
    })
  })
}

export async function getCaptchaImage(): Promise<CaptchaImage> {
  const res = await authRequest<CaptchaImageResponse>({
    url: '/captchaImage',
    method: 'GET',
  })
  const payload = res.data ?? res
  return {
    captchaOnOff: payload.captchaOnOff ?? true,
    uuid: payload.uuid,
    img: payload.img,
  }
}

export async function loginApi(form: LoginForm): Promise<string> {
  const res = await authRequest<LoginResponse>({
    url: '/login',
    method: 'POST',
    data: {
      username: form.username,
      password: form.password,
      code: form.code || '',
      uuid: form.uuid || '',
      loginType: form.loginType || 'app',
    },
  })
  if (!res.token) {
    throw new Error(res.msg || '登录失败')
  }
  return res.token
}

export async function getInfoApi(token: string): Promise<Required<Pick<GetInfoResponse, 'user' | 'roles' | 'permissions'>>> {
  const res = await authRequest<GetInfoResponse>({
    url: '/getInfo',
    method: 'GET',
    token,
  })
  if (!res.user) {
    throw new Error(res.msg || '获取用户信息失败')
  }
  return {
    user: res.user,
    roles: res.roles ?? [],
    permissions: res.permissions ?? [],
  }
}

export async function logoutApi(token: string): Promise<void> {
  await authRequest<{ code?: number, msg?: string }>({
    url: '/logout',
    method: 'POST',
    data: {},
    token,
  })
}
