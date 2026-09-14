import type { RememberedLogin } from '@/types/system/auth'

const REMEMBER_LOGIN_STORAGE_KEY = 'enow_pad_remember_login'

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

export function getRememberedLogin(): RememberedLogin | null {
  const raw = uni.getStorageSync(REMEMBER_LOGIN_STORAGE_KEY) as Partial<RememberedLogin> | undefined
  if (!raw || !isNonEmptyString(raw.username) || !isNonEmptyString(raw.password))
    return null

  return {
    username: raw.username,
    password: raw.password,
    remember: raw.remember !== false,
  }
}

export function saveRememberedLogin(login: Pick<RememberedLogin, 'username' | 'password'>) {
  uni.setStorageSync(REMEMBER_LOGIN_STORAGE_KEY, {
    username: login.username,
    password: login.password,
    remember: true,
  } satisfies RememberedLogin)
}

export function clearRememberedLogin() {
  uni.removeStorageSync(REMEMBER_LOGIN_STORAGE_KEY)
}
