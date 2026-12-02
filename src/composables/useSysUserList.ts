import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { SysHrUser } from '@/types/hr/sysHrUser'
import { listAllIncumbency } from '@/api/hr/user'

export interface SysUserOption extends Options {
  nickName?: string
  user?: SysHrUser
}

const cacheMap = new Map<string, SysHrUser[]>()
const pendingMap = new Map<string, Promise<SysHrUser[]>>()
const sharedList = ref<SysHrUser[]>([])
const sharedLoading = ref(false)

const unwrapList = <T>(res: T[] | ApiResult<T[]> | undefined): T[] => {
  if (!res)
    return []
  return Array.isArray(res) ? res : (res.data ?? [])
}

const cacheKey = (deptId?: number) => (deptId == null ? 'all' : `dept:${deptId}`)

export function toSysUserOptions(list: SysHrUser[]): SysUserOption[] {
  return (list || [])
    .map((u) => {
      const value = String(u.userCode || '').trim()
      const nickName = u.nickName || u.userName || ''
      return {
        value,
        label: value ? `${value} ${nickName}`.trim() : nickName,
        nickName,
        user: u,
      }
    })
    .filter(item => item.value)
}

export function useSysUserList() {
  const options = computed(() => toSysUserOptions(sharedList.value))

  const load = async (params?: { deptId?: number, force?: boolean }) => {
    const key = cacheKey(params?.deptId)
    if (!params?.force && cacheMap.has(key)) {
      const cached = cacheMap.get(key) || []
      if (key === 'all')
        sharedList.value = cached
      return cached
    }

    const pending = pendingMap.get(key)
    if (pending) {
      const rows = await pending
      if (key === 'all')
        sharedList.value = rows
      return rows
    }

    sharedLoading.value = true
    const request = listAllIncumbency(
      params?.deptId == null ? undefined : { deptId: params.deptId },
    )
      .then((res) => {
        const rows = unwrapList(res)
        cacheMap.set(key, rows)
        if (key === 'all')
          sharedList.value = rows
        return rows
      })
      .finally(() => {
        pendingMap.delete(key)
        sharedLoading.value = false
      })

    pendingMap.set(key, request)
    return request
  }

  return {
    list: sharedList,
    options,
    loading: sharedLoading,
    load,
  }
}
