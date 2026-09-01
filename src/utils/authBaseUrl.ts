/** 标准登录 /getInfo 等接口不在 /api 前缀下，与业务 API 基地址分离 */
export function resolveAuthBaseUrl(): string {
  const apiBase = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')
  if (!apiBase)
    return ''
  if (apiBase.endsWith('/api')) {
    return apiBase.slice(0, -4)
  }
  return apiBase
}
