<script setup lang="ts">
import type { FaceRecognizedUser } from '@/types/face/faceStatus'
import { recognizeFaces } from '@/api/face'
import { useGlobalToast } from '@/composables/useGlobalToast'

interface Props {
  /** 标题 */
  title?: string
  /** 提示文案 */
  tip?: string
  /** 只读（审核态） */
  disabled?: boolean
  /** 识别脸数上限，0 表示不限制 */
  limit?: number
  /** 合并多次识别结果（按 userId 去重） */
  merge?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  title: '人脸识别',
  tip: '可多人同框拍摄，识别后自动匹配已录入人脸的员工',
  disabled: false,
  limit: 0,
  merge: true,
})

const emit = defineEmits<{
  /** 识别成功：用户列表 + userId 列表 */
  recognized: [payload: { users: FaceRecognizedUser[], userIds: number[] }]
  change: [users: FaceRecognizedUser[]]
}>()

const model = defineModel<FaceRecognizedUser[]>({ default: () => [] })

const toast = useGlobalToast()
const recognizing = ref(false)
const lastMeta = reactive({
  faceCount: 0,
  matchedCount: 0,
  unknownCount: 0,
})

const displayUsers = computed(() => model.value || [])
const userIds = computed(() => displayUsers.value.map(u => Number(u.userId)).filter(Boolean))

function mergeUsers(prev: FaceRecognizedUser[], next: FaceRecognizedUser[]) {
  const map = new Map<number, FaceRecognizedUser>()
  prev.forEach((u) => {
    if (u?.userId != null)
      map.set(Number(u.userId), u)
  })
  next.forEach((u) => {
    if (u?.userId != null)
      map.set(Number(u.userId), u)
  })
  return Array.from(map.values())
}

function setUsers(next: FaceRecognizedUser[]) {
  model.value = next
  emit('change', next)
  emit('recognized', {
    users: next,
    userIds: next.map(u => Number(u.userId)).filter(Boolean),
  })
}

function removeUser(userId: number) {
  if (props.disabled)
    return
  setUsers(displayUsers.value.filter(u => Number(u.userId) !== Number(userId)))
}

function clearUsers() {
  if (props.disabled)
    return
  setUsers([])
  lastMeta.faceCount = 0
  lastMeta.matchedCount = 0
  lastMeta.unknownCount = 0
}

async function runRecognize(filePath: string) {
  recognizing.value = true
  try {
    const res = await recognizeFaces(filePath, { limit: props.limit, predictionCount: 1 })
    if (res?.code !== 200) {
      toast.error(res?.msg || '识别失败')
      return
    }
    const users = res.data?.users || []
    lastMeta.faceCount = res.data?.faceCount || 0
    lastMeta.matchedCount = res.data?.matchedCount || users.length
    lastMeta.unknownCount = res.data?.unknownCount || 0

    const next = props.merge ? mergeUsers(displayUsers.value, users) : users
    setUsers(next)

    if (!users.length) {
      toast.show(lastMeta.faceCount > 0
        ? `检测到 ${lastMeta.faceCount} 张人脸，但未匹配到已录入员工`
        : '未检测到人脸，请重新拍摄')
      return
    }
    const extra = lastMeta.unknownCount > 0 ? `，另有 ${lastMeta.unknownCount} 张未匹配` : ''
    toast.success(`识别到 ${users.length} 人${extra}`)
  }
  catch (e: any) {
    toast.error(e?.message || e?.msg || '识别失败')
  }
  finally {
    recognizing.value = false
  }
}

function takePhoto() {
  if (props.disabled || recognizing.value)
    return
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['camera'],
    success: (res) => {
      const path = res.tempFilePaths?.[0]
      if (path)
        runRecognize(path)
    },
    fail: (err) => {
      if (String(err?.errMsg || '').includes('cancel'))
        return
      toast.error('打开相机失败，请检查摄像头权限')
    },
  })
}

defineExpose({
  takePhoto,
  clearUsers,
  userIds,
})
</script>

<template>
  <view class="face-recognize">
    <view v-if="title || tip" class="face-recognize__header">
      <text v-if="title" class="face-recognize__title">
        {{ title }}
      </text>
      <text v-if="tip" class="face-recognize__tip">
        {{ tip }}
      </text>
    </view>

    <view class="face-recognize__actions">
      <wd-button
        size="small"
        type="primary"
        :loading="recognizing"
        :disabled="disabled || recognizing"
        @click="takePhoto"
      >
        {{ displayUsers.length ? '继续识别' : '拍照识别' }}
      </wd-button>
      <wd-button
        v-if="displayUsers.length && !disabled"
        size="small"
        plain
        :disabled="recognizing"
        @click="clearUsers"
      >
        清空
      </wd-button>
    </view>

    <view v-if="displayUsers.length" class="face-recognize__list">
      <view
        v-for="user in displayUsers"
        :key="user.userId"
        class="face-recognize__chip"
      >
        <image
          v-if="user.avatar"
          class="face-recognize__avatar"
          :src="user.avatar"
          mode="aspectFill"
        />
        <view class="face-recognize__info">
          <text class="face-recognize__name">
            {{ user.nickName || user.userName || user.userId }}
          </text>
          <text class="face-recognize__meta">
            {{ user.userName || '' }}
            <text v-if="user.similarity != null">
              · {{ Math.round(Number(user.similarity) * 100) }}%
            </text>
          </text>
        </view>
        <wd-icon
          v-if="!disabled"
          name="close-circle"
          size="18px"
          color="#999"
          @click="removeUser(Number(user.userId))"
        />
      </view>
    </view>
    <view v-else class="face-recognize__empty">
      <text class="face-recognize__empty-text">
        暂无识别结果
      </text>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.face-recognize {
  width: 100%;
}

.face-recognize__header {
  margin-bottom: 12px;
}

.face-recognize__title {
  display: block;
  font-size: 15px;
  font-weight: 600;
  color: var(--wot-color-text, #1a1a1a);
}

.face-recognize__tip {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: var(--wot-color-text-secondary, #999);
  line-height: 1.4;
}

.face-recognize__actions {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
}

.face-recognize__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.face-recognize__chip {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--wot-color-bg, #f5f5f5);
}

.face-recognize__avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  flex-shrink: 0;
  background: #ddd;
}

.face-recognize__info {
  flex: 1;
  min-width: 0;
}

.face-recognize__name {
  display: block;
  font-size: 14px;
  color: var(--wot-color-text, #1a1a1a);
}

.face-recognize__meta {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: var(--wot-color-text-secondary, #999);
}

.face-recognize__empty {
  padding: 12px;
  border-radius: 8px;
  background: var(--wot-color-bg, #f7f7f7);
}

.face-recognize__empty-text {
  font-size: 13px;
  color: var(--wot-color-text-secondary, #999);
}

.dark .face-recognize__chip,
.dark .face-recognize__empty {
  background: rgba(255, 255, 255, 0.06);
}
</style>