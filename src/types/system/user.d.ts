export interface User {
  userId?: number
  avatar?: string
  userName?: string
  nickName?: string
  phonenumber?: string
  email?: string
  sex?: string
  deptId?: number
  deptName?: string
  dept?: {
    deptId?: number
    deptName?: string
  }
  joinTime?: string
  /** 直接上级用户 ID */
  directSuperior?: number
  /** 直接上级姓名（接口联表带回） */
  openUserName?: string
  /** 职级编码，对应 sys_user.rank / sys_user_rank.code */
  rank?: string
  /** 岗位列表，来自 sys_user_post + sys_post */
  posts?: Array<{
    postId?: number
    postName?: string
  }>
}
