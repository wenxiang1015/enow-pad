export interface CaptchaImage {
  captchaOnOff: boolean
  uuid?: string
  img?: string
}

export interface RememberedLogin {
  username: string
  password: string
  remember: boolean
}
