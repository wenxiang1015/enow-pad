import { getActivePinia } from 'pinia'
import router from '@/router'

let unauthorizedHandling = false

const LOGIN_ROUTE_NAME = 'login'

interface AuthStoreLike {
  clearSession: () => void
  token?: string
}

type PiniaWithStores = NonNullable<ReturnType<typeof getActivePinia>> & {
  _s: Map<string, AuthStoreLike>
}

function getAuthStore(): AuthStoreLike | undefined {
  const pinia = getActivePinia() as PiniaWithStores | undefined
  return pinia?._s.get('auth')
}

export function hasLocalAuthToken(): boolean {
  try {
    const store = getAuthStore()
    if (store?.token)
      return true
    const authStr = uni.getStorageSync('auth')
    if (!authStr)
      return false
    const auth = typeof authStr === 'string' ? JSON.parse(authStr) : authStr
    return !!auth?.token
  }
  catch {
    return false
  }
}

export function clearLocalAuthSession() {
  const store = getAuthStore()
  if (store) {
    store.clearSession()
    return
  }
  uni.removeStorageSync('auth')
}

function isOnLoginPage(): boolean {
  try {
    const pages = getCurrentPages()
    const current = pages[pages.length - 1] as { route?: string } | undefined
    const route = current?.route || ''
    return route === 'pages/login' || route.endsWith('/pages/login')
  }
  catch {
    return false
  }
}

/**
 * 401 ��¼ʧЧʱ�����Ự����ת��¼ҳ��
 * ��¼ҳ / δ��¼̬����������Ч token��ʱ��������ֱ����ת��
 * ����������HTTP 200 + ҵ�� code 401��
 */
export function handleUnauthorizedSession(message = '��¼�ѹ��ڣ������µ�¼') {
  if (unauthorizedHandling)
    return
  unauthorizedHandling = true

  const onLogin = isOnLoginPage()
  const hadToken = hasLocalAuthToken()
  clearLocalAuthSession()

  if (onLogin) {
    unauthorizedHandling = false
    return
  }

  const releaseLock = () => {
    setTimeout(() => {
      unauthorizedHandling = false
    }, 800)
  }

  const goLogin = () => {
    router.replaceAll({ name: LOGIN_ROUTE_NAME })
    releaseLock()
  }

  if (!hadToken) {
    goLogin()
    return
  }

  uni.showModal({
    title: '��ʾ',
    content: message,
    showCancel: false,
    confirmText: '���µ�¼',
    success: goLogin,
    fail: goLogin,
  })
}
