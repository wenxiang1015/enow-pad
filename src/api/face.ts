import type { ApiResult } from '@/types/common/apiResult'
import type { FaceEnrollResult, FaceRecognizeResult, FaceStatus, FaceUserPreview } from '@/types/face/faceStatus'
import http from '@/utils/request'

export function toFaceDataUrl(base64?: string) {
  if (!base64)
    return ''
  if (base64.startsWith('data:'))
    return base64
  return `data:image/jpeg;base64,${base64}`
}

export function getFaceStatus() {
  return http.get<ApiResult<FaceStatus>>('/face/status', undefined, { skipLoading: true })
}

export async function getFaceImg(imageId: string) {
  const res = await http.get<ApiResult<string>>(`/face/img/${imageId}`, undefined, { skipLoading: true })
  if (res?.code !== 200 || !res.data)
    throw new Error(res?.msg || '人脸图片读取失败')
  return toFaceDataUrl(res.data)
}

export function enrollFace(filePath: string) {
  return http.upload<ApiResult<FaceEnrollResult>>('/face/enroll', filePath, 'file', {
    timeout: 60000,
  })
}

export function recognizeFaces(filePath: string, options?: { limit?: number, predictionCount?: number }) {
  const formData: Record<string, string | number | boolean> = {}
  if (options?.limit !== undefined)
    formData.limit = options.limit
  if (options?.predictionCount !== undefined)
    formData.predictionCount = options.predictionCount
  return http.upload<ApiResult<FaceRecognizeResult>>('/face/recognize', filePath, 'file', {
    timeout: 60000,
    formData: Object.keys(formData).length ? formData : undefined,
  })
}

export function deleteFaceImg(imageId: string) {
  return http.delete<ApiResult<FaceStatus>>(`/face/img/${imageId}`)
}

export function clearFace() {
  return http.delete<ApiResult<FaceStatus>>('/face')
}

export function previewUserFaces(userIds: number[]) {
  return http.post<ApiResult<FaceUserPreview[]>>('/face/preview', { userIds }, { skipLoading: true })
}

export function getUserFaceStatus(userId: number) {
  return http.get<ApiResult<FaceStatus>>(`/face/user/${userId}/status`, undefined, { skipLoading: true })
}

export async function getUserFaceImg(userId: number, imageId: string) {
  const res = await http.get<ApiResult<string>>(`/face/user/${userId}/img/${imageId}`, undefined, { skipLoading: true })
  if (res?.code !== 200 || !res.data)
    throw new Error(res?.msg || '人脸图片读取失败')
  return toFaceDataUrl(res.data)
}

export function enrollUserFace(userId: number, filePath: string) {
  return http.upload<ApiResult<FaceEnrollResult>>(`/face/user/${userId}/enroll`, filePath, 'file', {
    timeout: 60000,
  })
}

export function deleteUserFaceImg(userId: number, imageId: string) {
  return http.delete<ApiResult<FaceStatus>>(`/face/user/${userId}/img/${imageId}`)
}

export function clearUserFace(userId: number) {
  return http.delete<ApiResult<FaceStatus>>(`/face/user/${userId}`)
}
