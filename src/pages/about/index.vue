<script setup lang="ts">
import type { ThemeColorOption } from '@/composables/types/theme'
import type { ApiResult } from '@/types/common/apiResult'
import type { User } from '@/types/system/user'
import dayjs from 'dayjs'
import { useAuthStore } from '@/store/authStore'
import http from '@/utils/request'
import { clearDictData, getDictLabel } from '@/utils/tools'

const DEFAULT_AVATAR = 'https://enow.oss-cn-beijing.aliyuncs.com/images/20240521/1716270633460.png'
const SEX_FALLBACK: Record<string, string> = {
  0: '男',
  1: '女',
  2: '未知',
}

const authStore = useAuthStore()
const {
  theme,
  toggleTheme,
  currentThemeColor,
  showThemeColorSheet,
  themeColorOptions,
  openThemeColorPicker,
  closeThemeColorPicker,
  selectThemeColor,
} = useManualTheme()

definePage({
  name: 'about',
  layout: 'tabbar',
  style: {
    navigationStyle: 'custom',
  },
})

const isDark = computed(() => theme.value === 'dark')
const userInfo = computed(() => authStore.user || {})
const avatarUrl = computed(() => userInfo.value.avatar || DEFAULT_AVATAR)
const displayName = computed(() => userInfo.value.nickName || '未设置姓名')
const postName = computed(() => {
  const posts = userInfo.value.posts
  if (!Array.isArray(posts) || posts.length === 0)
    return ''
  return posts.map(item => String(item?.postName || '').trim()).filter(Boolean).join(' / ')
})
const rankCode = computed(() => {
  const rank = userInfo.value.rank
  if (rank === undefined || rank === null || String(rank).trim() === '')
    return ''
  return String(rank).trim()
})
const postRankText = computed(() => {
  if (postName.value && rankCode.value)
    return `${postName.value}-${rankCode.value}`
  return postName.value || rankCode.value
})
const accountText = computed(() => userInfo.value.userName || '-')
const phoneText = computed(() => userInfo.value.phonenumber || '-')
const emailText = computed(() => userInfo.value.email || '-')
const deptName = computed(() => userInfo.value.deptName || userInfo.value.dept?.deptName || '-')
const superiorName = computed(() => userInfo.value.openUserName || '-')
const sexLabel = computed(() => {
  const sex = userInfo.value.sex
  if (sex === undefined || sex === null || sex === '')
    return '-'
  try {
    return getDictLabel('sys_user_sex', String(sex)) || SEX_FALLBACK[String(sex)] || '-'
  }
  catch {
    return SEX_FALLBACK[String(sex)] || '-'
  }
})
const joinTimeText = computed(() => {
  const value = userInfo.value.joinTime
  if (!value)
    return '-'
  const parsed = dayjs(value)
  return parsed.isValid() ? parsed.format('YYYY-MM-DD') : String(value).slice(0, 10)
})

function handleThemeColorSelect(option: ThemeColorOption) {
  selectThemeColor(option)
}

async function loadUserInfo() {
  try {
    const res = await http.get<ApiResult<User>>('/user', undefined, { skipLoading: true })
    if (res?.code === 200 && res.data)
      authStore.setUser(res.data)
  }
  catch {
    // 保留登录时已写入的用户信息
  }
}

function logOut() {
  uni.showModal({
    title: '提示',
    content: '确定要退出登录吗？',
    success: async (res) => {
      if (res.confirm) {
        await authStore.logout()
        clearDictData()
        uni.reLaunch({ url: '/pages/login' })
      }
    },
  })
}

onShow(() => {
  loadUserInfo()
})
</script>

<template>
  <wd-navbar title="我的" safe-area-inset-top>
    <template #left>
      <view class="flex items-center gap-2">
        <text class="text-3 wot-text-text-secondary">
          暗黑
        </text>
        <wd-switch
          :model-value="isDark"
          active-text="开"
          inactive-text="关"
          @change="({ value }) => toggleTheme(value ? 'dark' : 'light')"
        />
      </view>
    </template>
    <template #right>
      <wd-button round variant="plain" size="small" @click="openThemeColorPicker">
        <view class="flex items-center gap-2">
          <view
            class="h-4 w-4 rounded-full"
            :style="{ backgroundColor: currentThemeColor.primary }"
          />
          <text>{{ currentThemeColor.name }}</text>
        </view>
      </wd-button>
    </template>
  </wd-navbar>

  <view class="box-border px-3 py-3">
    <view class="profile-header mb-3 flex items-center rounded-2 bg-white p-4 shadow-sm dark:bg-[var(--wot-dark-background2)]">
      <image
        class="avatar h-16 w-16 shrink-0 rounded-full"
        :src="avatarUrl"
        mode="aspectFill"
      />
      <view class="ml-3 min-w-0">
        <view class="mb-1 text-4.5 font-semibold wot-text-text-main">
          {{ displayName }}
        </view>
        <view class="flex items-center">
          <text class="text-3 wot-text-text-secondary">
            账号：{{ accountText }}
          </text>
          <text
            v-if="postRankText"
            class="ml-3 text-3 wot-text-text-secondary"
          >
            {{ postRankText }}
          </text>
        </view>
      </view>
    </view>

    <view class="info-card mb-4 overflow-hidden rounded-2 bg-white shadow-sm dark:bg-[var(--wot-dark-background2)]">
      <view class="info-item">
        <text class="info-label">
          手机号
        </text>
        <text class="info-value">
          {{ phoneText }}
        </text>
      </view>
      <view class="info-item">
        <text class="info-label">
          邮箱
        </text>
        <text class="info-value">
          {{ emailText }}
        </text>
      </view>
      <view class="info-item">
        <text class="info-label">
          部门
        </text>
        <text class="info-value">
          {{ deptName }}
        </text>
      </view>
      <view class="info-item">
        <text class="info-label">
          直接上级
        </text>
        <text class="info-value">
          {{ superiorName }}
        </text>
      </view>
      <view class="info-item">
        <text class="info-label">
          性别
        </text>
        <text class="info-value">
          {{ sexLabel }}
        </text>
      </view>
      <view class="info-item last">
        <text class="info-label">
          入职日期
        </text>
        <text class="info-value">
          {{ joinTimeText }}
        </text>
      </view>
    </view>

    <view
      class="logout-btn flex items-center justify-center rounded-2 bg-white shadow-sm dark:bg-[var(--wot-dark-background2)]"
      @click="logOut"
    >
      <text class="text-4 text-red-500">
        退出登录
      </text>
    </view>
  </view>

  <wd-action-sheet
    v-model="showThemeColorSheet"
    title="选择主题色"
    :close-on-click-action="true"
    @cancel="closeThemeColorPicker"
  >
    <view class="px-4 pb-4">
      <view
        v-for="option in themeColorOptions"
        :key="option.value"
        class="flex items-center justify-between border-b py-3 wot-border-border-main last:border-b-0"
        @click="handleThemeColorSelect(option)"
      >
        <view class="flex items-center gap-3">
          <view
            class="h-6 w-6 border-2 rounded-full wot-border-border-main"
            :style="{ backgroundColor: option.primary }"
          />
          <text class="text-4 wot-text-text-main">
            {{ option.name }}
          </text>
        </view>
        <wd-icon
          v-if="currentThemeColor.value === option.value"
          name="check"
          :color="option.primary"
          size="20px"
        />
      </view>
    </view>
    <wd-gap :height="50" />
  </wd-action-sheet>
</template>

<style lang="scss" scoped>
.info-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 52px;
  padding: 0 16px;
  border-bottom: 1px solid var(--wot-color-border-light, #f0f0f0);
}

.info-item.last {
  border-bottom: none;
}

.info-label {
  flex-shrink: 0;
  font-size: 15px;
  color: var(--wot-color-text-secondary, #666);
}

.info-value {
  margin-left: 16px;
  font-size: 15px;
  color: var(--wot-color-text, #1a1a1a);
  text-align: right;
  word-break: break-all;
}

.logout-btn {
  height: 48px;
}

.dark .info-item {
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

.dark .info-label {
  color: var(--wot-dark-color, #a1a1a1);
}

.dark .info-value {
  color: var(--wot-dark-color, #f5f5f5);
}
</style>
