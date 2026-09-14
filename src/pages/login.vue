<script setup lang="ts">
import { getCaptchaImage } from '@/api/auth'
import { useAuthStore } from '@/store/authStore'
import {
  clearRememberedLogin,
  getRememberedLogin,
  saveRememberedLogin,
} from '@/utils/rememberLogin'
import { ensureDictData } from '@/utils/tools'

definePage({
  name: 'login',
  style: {
    'navigationStyle': 'custom',
    'navigationBarTextStyle': 'black',
    'backgroundColor': '#eef3fb',
    'backgroundColorTop': '#e8eef8',
    'backgroundColorBottom': '#f6d5dc',
    'app-plus': {
      bounce: 'none',
      scrollIndicator: 'none',
    },
  },
})

const PORTRAIT_BG = '/static/loginBC_1080x1882.9.png'
const LANDSCAPE_BG = '/static/loginBC2.png'
const PORTRAIT_SIZE = { width: 1080, height: 1882 }
const LANDSCAPE_SIZE = { width: 1448, height: 1086 }
const FORM_TOP_RATIO = 0.535
const PORTRAIT_FORM_MAX_WIDTH = 420
const LANDSCAPE_CARD_MAX_WIDTH = 400
const LANDSCAPE_CARD_MIN_WIDTH = 320
const FORM_MIN_SIDE = 24

const GlobalToast = useGlobalToast()
const authStore = useAuthStore()

const form = reactive({
  userName: '',
  password: '',
  code: '',
  uuid: '',
})

const submitting = ref(false)
const layoutReady = ref(false)
const captchaImg = ref('')
const captchaEnabled = ref(true)
const rememberLogin = ref(true)
const hasRememberedCredentials = ref(false)
const autoLoginTried = ref(false)
const viewport = reactive({
  width: 375,
  height: 667,
  safeTop: 0,
  safeBottom: 0,
  safeLeft: 0,
  safeRight: 0,
})

const isLandscape = computed(() => viewport.width > viewport.height)
const portraitFormHeight = computed(() => captchaEnabled.value ? 340 : 270)
const landscapeCardHeight = computed(() => captchaEnabled.value ? 480 : 420)

function readViewport() {
  const info = typeof uni.getWindowInfo === 'function'
    ? uni.getWindowInfo()
    : uni.getSystemInfoSync()

  viewport.width = info.windowWidth || 375
  viewport.height = info.windowHeight || 667
  viewport.safeTop = info.safeAreaInsets?.top
    ?? info.statusBarHeight
    ?? 0
  viewport.safeBottom = info.safeAreaInsets?.bottom ?? 0
  viewport.safeLeft = info.safeAreaInsets?.left ?? 0
  viewport.safeRight = info.safeAreaInsets?.right ?? 0
}

function getCoverRect(
  viewW: number,
  viewH: number,
  imgW: number,
  imgH: number,
) {
  const imageRatio = imgW / imgH
  const viewRatio = viewW / viewH
  if (viewRatio > imageRatio) {
    const drawW = viewW
    const drawH = viewW / imageRatio
    return {
      drawW,
      drawH,
      offsetX: 0,
      offsetY: (viewH - drawH) / 2,
    }
  }
  const drawH = viewH
  const drawW = viewH * imageRatio
  return {
    drawW,
    drawH,
    offsetX: (viewW - drawW) / 2,
    offsetY: 0,
  }
}

function toBoxStyle(rect: { drawW: number, drawH: number, offsetX: number, offsetY: number }) {
  return {
    width: `${rect.drawW}px`,
    height: `${rect.drawH}px`,
    left: `${rect.offsetX}px`,
    top: `${rect.offsetY}px`,
  }
}

const pageStyle = computed(() => ({
  width: `${viewport.width}px`,
  height: `${viewport.height}px`,
}))

const portraitBgStyle = computed(() => toBoxStyle(
  getCoverRect(viewport.width, viewport.height, PORTRAIT_SIZE.width, PORTRAIT_SIZE.height),
))

const landscapeBgStyle = computed(() => toBoxStyle(
  getCoverRect(viewport.width, viewport.height, LANDSCAPE_SIZE.width, LANDSCAPE_SIZE.height),
))

const formStyle = computed(() => {
  const { width: viewW, height: viewH, safeTop, safeBottom, safeLeft, safeRight } = viewport

  if (isLandscape.value) {
    const width = Math.min(
      LANDSCAPE_CARD_MAX_WIDTH,
      Math.max(LANDSCAPE_CARD_MIN_WIDTH, viewW * 0.34),
      viewW - safeLeft - safeRight - 48,
    )
    const rightGap = Math.max(safeRight + 36, viewW * 0.07)
    const left = Math.max(safeLeft + 24, viewW - rightGap - width)
    const top = Math.max(safeTop + 24, (viewH - landscapeCardHeight.value) / 2)
    return {
      top: `${top}px`,
      left: `${left}px`,
      width: `${width}px`,
    }
  }

  const cover = getCoverRect(viewW, viewH, PORTRAIT_SIZE.width, PORTRAIT_SIZE.height)
  const width = Math.min(PORTRAIT_FORM_MAX_WIDTH, Math.max(viewW - FORM_MIN_SIDE * 2, 240))
  const left = (viewW - width) / 2
  const rawTop = cover.offsetY + cover.drawH * FORM_TOP_RATIO
  const minTop = safeTop + 12
  const maxTop = Math.max(viewH - portraitFormHeight.value - safeBottom - 12, minTop)
  const top = Math.min(Math.max(rawTop, minTop), maxTop)

  return {
    top: `${top}px`,
    left: `${left}px`,
    width: `${width}px`,
  }
})

function handleResize() {
  readViewport()
}

function loadRememberedLogin() {
  const rememberedLogin = getRememberedLogin()
  if (!rememberedLogin) {
    rememberLogin.value = true
    return
  }
  form.userName = rememberedLogin.username
  form.password = rememberedLogin.password
  rememberLogin.value = rememberedLogin.remember
  hasRememberedCredentials.value = true
}

function handleRememberChange({ value }: { value: boolean }) {
  rememberLogin.value = value
  if (!value) {
    hasRememberedCredentials.value = false
    clearRememberedLogin()
  }
}

async function getCaptcha() {
  try {
    const res = await getCaptchaImage()
    if (res.captchaOnOff === false) {
      captchaEnabled.value = false
      captchaImg.value = ''
      form.code = ''
      form.uuid = ''
      return
    }
    captchaEnabled.value = true
    if (res.img && res.uuid) {
      captchaImg.value = `data:image/gif;base64,${res.img}`
      form.uuid = res.uuid
      form.code = ''
    }
  }
  catch (error) {
    GlobalToast.error(error instanceof Error ? `获取验证码失败 ${error.message}` : '获取验证码失败')
  }
}

async function tryAutoLogin() {
  if (autoLoginTried.value || !hasRememberedCredentials.value || captchaEnabled.value)
    return
  autoLoginTried.value = true
  await submit({ automatic: true })
}

async function submit(options: { automatic?: boolean } = {}) {
  const userName = form.userName.trim()
  const password = form.password
  if (!userName || !password) {
    if (!options.automatic)
      GlobalToast.error(!userName ? '请输入账号' : '请输入密码')
    return
  }
  if (captchaEnabled.value && !form.code.trim()) {
    if (!options.automatic)
      GlobalToast.error('请输入验证码')
    return
  }

  submitting.value = true
  try {
    await authStore.login({
      userName,
      password,
      code: captchaEnabled.value ? form.code.trim() : undefined,
      uuid: captchaEnabled.value ? form.uuid : undefined,
    })
    if (rememberLogin.value) {
      saveRememberedLogin({
        username: userName,
        password,
      })
    }
    else {
      clearRememberedLogin()
    }
    try {
      await ensureDictData(true)
    }
    catch {
      // 字典拉取失败不阻断登录
    }
    if (!options.automatic)
      GlobalToast.success('登录成功')
    uni.reLaunch({ url: '/pages/index/index' })
  }
  catch (error) {
    if (!options.automatic)
      GlobalToast.error(error instanceof Error ? error.message : '登录失败')
    if (captchaEnabled.value)
      await getCaptcha()
  }
  finally {
    submitting.value = false
  }
}

readViewport()

onReady(() => {
  readViewport()
  nextTick(() => {
    layoutReady.value = true
  })
  if (typeof uni.onWindowResize === 'function')
    uni.onWindowResize(handleResize)
})

onMounted(async () => {
  loadRememberedLogin()
  await getCaptcha()
  await tryAutoLogin()
})

onResize(() => {
  handleResize()
})

onUnmounted(() => {
  if (typeof uni.offWindowResize === 'function')
    uni.offWindowResize(handleResize)
})
</script>

<template>
  <view
    class="login-page"
    :class="{
      'is-ready': layoutReady,
      'is-landscape': isLandscape,
    }"
    :style="pageStyle"
  >
    <image
      class="login-bg"
      :class="{ 'is-active': !isLandscape }"
      :src="PORTRAIT_BG"
      mode="scaleToFill"
      :style="portraitBgStyle"
    />
    <image
      class="login-bg"
      :class="{ 'is-active': isLandscape }"
      :src="LANDSCAPE_BG"
      mode="scaleToFill"
      :style="landscapeBgStyle"
    />

    <view
      class="login-form"
      :class="{ 'is-card': isLandscape }"
      :style="formStyle"
    >
      <view class="login-heading">
        <text class="login-heading__title">
          欢迎登录
        </text>
        <text class="login-heading__sub">
          开启您的宜侬之旅
        </text>
      </view>

      <wd-input
        v-model="form.userName"
        placeholder="请输入账号"
        no-border
        clearable
        confirm-type="next"
        custom-class="login-field"
      >
        <template #prefix>
          <wd-icon name="user" size="18px" color="#8b9bb4" />
        </template>
      </wd-input>

      <wd-input
        v-model="form.password"
        placeholder="请输入密码"
        no-border
        show-password
        clearable
        confirm-type="done"
        custom-class="login-field"
        @confirm="submit()"
      >
        <template #prefix>
          <wd-icon name="lock-on" size="18px" color="#8b9bb4" />
        </template>
      </wd-input>

      <view v-if="captchaEnabled" class="login-captcha">
        <view class="login-captcha__field">
          <wd-input
            v-model="form.code"
            placeholder="请输入验证码"
            no-border
            clearable
            confirm-type="done"
            custom-class="login-field"
            @confirm="submit()"
          />
        </view>
        <image
          v-if="captchaImg"
          class="login-captcha__img"
          :src="captchaImg"
          mode="aspectFill"
          @click="getCaptcha"
        />
        <view
          v-else
          class="login-captcha__img login-captcha__placeholder"
          @click="getCaptcha"
        >
          加载中...
        </view>
      </view>

      <view class="login-remember">
        <text class="login-remember__label">
          记住账号密码
        </text>
        <wd-switch
          :model-value="rememberLogin"
          size="22px"
          active-color="#ff5b7a"
          @change="handleRememberChange"
        />
      </view>

      <wd-button
        size="large"
        round
        block
        :loading="submitting"
        custom-class="login-submit"
        @click="submit()"
      >
        登录
      </wd-button>
    </view>
  </view>
</template>

<style scoped lang="scss">
.login-page {
  position: relative;
  overflow: hidden;
  background: #eef3fb;
  touch-action: manipulation;
}

.login-bg {
  position: absolute;
  z-index: 0;
  opacity: 0;
}

.login-bg.is-active {
  z-index: 1;
  opacity: 1;
}

.login-form {
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 18px;
  box-sizing: border-box;
  padding: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.login-form.is-card {
  gap: 16px;
  padding: 36px 32px 32px;
  border-radius: 28px;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 18px 48px rgba(90, 120, 170, 0.14);
}

.login-heading {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  opacity: 0;
  max-height: 0;
  margin-bottom: 0;
  transform: translateY(-8px);
}

.login-form.is-card .login-heading {
  opacity: 1;
  max-height: 120px;
  margin-bottom: 8px;
  transform: translateY(0);
}

.login-heading__title {
  color: #2b3d66;
  font-size: 26px;
  font-weight: 700;
  line-height: 1.3;
}

.login-heading__sub {
  margin-top: 6px;
  color: #8b97ad;
  font-size: 13px;
  line-height: 1.4;
}

.login-captcha {
  display: flex;
  align-items: center;
  gap: 12px;
}

.login-captcha__field {
  flex: 1;
  min-width: 0;
}

.login-captcha__img {
  width: 112px;
  height: 48px;
  flex-shrink: 0;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 8px 20px rgba(90, 110, 150, 0.08);
}

.login-form.is-card .login-captcha__img {
  background: #ffffff;
  box-shadow: 0 6px 16px rgba(90, 110, 150, 0.08);
}

.login-captcha__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #8b97ad;
  font-size: 12px;
}

.login-remember {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 28px;
  padding: 0 6px;
}

.login-remember__label {
  color: #5d6b82;
  font-size: 13px;
  line-height: 1.4;
}

.login-page.is-ready .login-bg {
  transition: opacity 0.42s ease;
}

.login-page.is-ready .login-form {
  transition:
    left 0.42s ease,
    top 0.42s ease,
    width 0.42s ease,
    padding 0.42s ease,
    border-radius 0.42s ease,
    background-color 0.42s ease,
    box-shadow 0.42s ease,
    gap 0.42s ease;
}

.login-page.is-ready .login-heading {
  transition:
    opacity 0.36s ease,
    max-height 0.36s ease,
    margin-bottom 0.36s ease,
    transform 0.36s ease;
}

:deep(.login-field) {
  height: 48px !important;
  padding: 0 18px !important;
  border: none !important;
  border-radius: 999px !important;
  background: rgba(255, 255, 255, 0.94) !important;
  box-shadow: 0 8px 20px rgba(90, 110, 150, 0.08);
}

.login-form.is-card :deep(.login-field) {
  background: #ffffff !important;
  box-shadow: 0 6px 16px rgba(90, 110, 150, 0.08);
}

:deep(.login-field .wd-input__inner),
:deep(.login-field .wd-input__body),
:deep(.login-field .wd-input__value) {
  background: transparent !important;
}

:deep(.login-field .wd-input__placeholder) {
  color: #b7c0cf !important;
}

:deep(.login-submit) {
  height: 48px !important;
  margin-top: 8px;
  border: none !important;
  font-size: 16px !important;
  font-weight: 600 !important;
  color: #ffffff !important;
  background: linear-gradient(90deg, #ff7aa8 0%, #ff5b7a 52%, #ff4e6a 100%) !important;
  box-shadow: 0 10px 20px rgba(255, 90, 120, 0.28);
}

.login-form.is-card :deep(.login-submit) {
  margin-top: 10px;
  background: linear-gradient(90deg, #ff6b85 0%, #f0485f 100%) !important;
  box-shadow: 0 10px 20px rgba(240, 72, 95, 0.28);
}

:deep(.login-submit::after) {
  border: none;
}

:deep(.login-submit.wd-button--disabled),
:deep(.login-submit.is-loading) {
  opacity: 0.82;
}
</style>
