export interface FaceThumb {
  imageId?: string
  imgBase64?: string
}

export interface FaceStatus {
  subject?: string
  enrolled?: boolean
  count?: number
  imageIds?: string[]
  faces?: FaceThumb[]
}

/** 人员列表里的人脸缩略图 */
export interface FaceUserPreview {
  userId: number
  enrolled?: boolean
  count?: number
  imageId?: string
  imgBase64?: string
}

export interface FaceEnrollResult {
  subject?: string
  imageId?: string
  count?: number
}

/** 识别匹配到的系统用户 */
export interface FaceRecognizedUser {
  userId: number
  userCode?: string
  userName?: string
  nickName?: string
  avatar?: string
  phonenumber?: string
  similarity?: number
}

export interface FaceRecognizeResult {
  users: FaceRecognizedUser[]
  userIds: number[]
  faceCount?: number
  matchedCount?: number
  unknownCount?: number
  similarityThreshold?: number
}