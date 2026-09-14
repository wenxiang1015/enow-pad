import type { User } from '@/types/system/user'
import { defineStore } from 'pinia'
import { getInfoApi, loginApi, logoutApi } from '@/api/auth'

/** User payload from /getInfo */
export type AuthUser = User

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: undefined as string | undefined,
    user: null as AuthUser | null,
    perms: [] as string[],
    roles: [] as string[],
  }),
  getters: {
    isLogin: state => !!state.token,
  },
  actions: {
    setSession(payload: { token: string, user: AuthUser, perms: string[], roles: string[] }) {
      this.token = payload.token
      this.user = payload.user
      this.perms = payload.perms
      this.roles = payload.roles
    },
    setUser(user: AuthUser) {
      this.user = user
    },
    async login(form: { userName: string, password: string, code?: string, uuid?: string }) {
      const token = await loginApi({
        username: form.userName.trim(),
        password: form.password,
        code: form.code,
        uuid: form.uuid,
        loginType: 'app',
      })
      this.token = token
      const profile = await getInfoApi(token)
      this.setSession({
        token,
        user: profile.user,
        perms: profile.permissions,
        roles: profile.roles,
      })
      return profile
    },
    async logout() {
      if (this.token) {
        try {
          await logoutApi(this.token)
        }
        catch {
          // 本地会话仍应清除
        }
      }
      this.clearSession()
    },
    clearSession() {
      this.token = undefined
      this.user = null
      this.perms = []
      this.roles = []
    },
  },
})
