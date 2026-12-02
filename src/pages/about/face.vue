<script setup lang="ts">
import type { FaceStatus } from '@/types/face/faceStatus'
import { clearFace, deleteFaceImg, enrollFace, getFaceImg, getFaceStatus, toFaceDataUrl } from '@/api/face'
import { useGlobalToast } from '@/composables/useGlobalToast'
import guideFront from '@/static/face/guide-front.jpg'
import guideLeft from '@/static/face/guide-left.jpg'
import guideRight from '@/static/face/guide-right.jpg'

definePage({
  name: 'faceEnroll',
  style: {
    navigationBarTitleText: '人脸录入',
  },
})

interface FaceSlot {
  key: string
  title: string
  hint: string
  guide: string
  imageId: string
  src: string
  uploading: boolean
}

const toast = useGlobalToast()
const MAX_FACES = 3

const loading = ref(false)
const status = reactive<FaceStatus>({
  enrolled: false,
  count: 0,
  imageIds: [],
})

const slots = reactive<FaceSlot[]>([
  { key: 'left', title: '左侧脸', hint: '左侧45度', guide: guideRight, imageId: '', src: '', uploading: false },
  { key: 'front', title: '正脸', hint: '正面平视', guide: guideFront, imageId: '', src: '', uploading: false },
  { key: 'right', title: '右侧脸', hint: '右侧45度', guide: guideLeft, imageId: '', src: '', uploading: false },
])

const statusText = computed(() => {
  if (!status.enrolled)
    return '未录入'
  return `已录入 ${status.count || 0} 张`
})

function applyStatus(data?: FaceStatus) {
  const faces = data?.faces || []
  const imageIds = (data?.imageIds && data.imageIds.length)
    ? data.imageIds
    : faces.map(item => item.imageId).filter((id): id is string => !!id)
  status.enrolled = !!data?.enrolled || imageIds.length > 0
  status.count = data?.count ?? imageIds.length
  status.subject = data?.subject
  status.imageIds = imageIds
  slots.forEach((slot, index) => {
    const face = faces[index]
    const imageId = face?.imageId || imageIds[index] || ''
    slot.imageId = imageId
    if (face?.imgBase64)
      slot.src = toFaceDataUrl(face.imgBase64)
    else if (!imageId)
      slot.src = ''
  })
}

function resetSlots() {
  slots.forEach((slot) => {
    slot.imageId = ''
    slot.src = ''
    slot.uploading = false
  })
}

async function loadMissingThumbs() {
  const missing = slots.filter(slot => slot.imageId && !slot.src)
  if (!missing.length)
    return
  const results = await Promise.allSettled(missing.map(async (slot) => {
    slot.src = await getFaceImg(slot.imageId)
  }))
  if (results.some(item => item.status === 'rejected'))
    toast.error('部分人脸照片回显失败')
}

async function loadStatus() {
  loading.value = true
  try {
    const res = await getFaceStatus()
    if (res?.code === 200 && res.data) {
      applyStatus(res.data)
      await loadMissingThumbs()
    }
  }
  catch (e: any) {
    toast.error(e?.message || e?.msg || '获取人脸状态失败')
  }
  finally {
    loading.value = false
  }
}

function handleSlotClick(index: number) {
  takePhoto(index)
}

function takePhoto(index: number) {
  const slot = slots[index]
  if (!slot || slot.uploading)
    return
  const isRetake = !!(slot.imageId || slot.src)
  if (!isRetake && (status.count || 0) >= MAX_FACES) {
    toast.show(`最多录入 ${MAX_FACES} 张，请先清除后重录`)
    return
  }
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['camera'],
    success: (res) => {
      const path = res.tempFilePaths?.[0]
      if (path)
        confirmEnroll(index, path)
    },
    fail: (err) => {
      if (String(err?.errMsg || '').includes('cancel'))
        return
      toast.error('打开相机失败，请检查摄像头权限')
    },
  })
}

async function confirmEnroll(index: number, filePath: string) {
  const slot = slots[index]
  if (!slot)
    return
  const oldImageId = slot.imageId
  const oldSrc = slot.src
  slot.uploading = true
  slot.src = filePath
  try {
    const res = await enrollFace(filePath)
    if (res?.code !== 200) {
      slot.src = oldSrc
      toast.error(res?.msg || '录入失败')
      return
    }
    if (oldImageId) {
      try {
        await deleteFaceImg(oldImageId)
      }
      catch {
        // 新照片已录入，旧照片删除失败不影响当前回显
      }
    }
    slot.imageId = res.data?.imageId || slot.imageId
    status.count = res.data?.count ?? (oldImageId ? status.count : (status.count || 0) + 1)
    status.enrolled = (status.count || 0) > 0
    toast.success(oldImageId ? `${slot.title}已重拍` : (res.msg || `${slot.title}录入成功`))
    await loadStatus()
  }
  catch (e: any) {
    slot.src = oldSrc
    toast.error(e?.message || e?.msg || '录入失败')
  }
  finally {
    slot.uploading = false
  }
}

function handleClear() {
  uni.showModal({
    title: '提示',
    content: '确定清除已录入的人脸吗？清除后需重新拍摄录入。',
    success: async (res) => {
      if (!res.confirm)
        return
      try {
        const result = await clearFace()
        if (result?.code !== 200) {
          toast.error(result?.msg || '清除失败')
          return
        }
        status.enrolled = false
        status.count = 0
        status.imageIds = []
        resetSlots()
        toast.success(result.msg || '已清除')
      }
      catch (e: any) {
        toast.error(e?.message || e?.msg || '清除失败')
      }
    },
  })
}

onShow(() => {
  loadStatus()
})
</script>

<template>
  <view class="box-border px-3 py-3">
    <view class="mb-3 overflow-hidden rounded-2 bg-white p-4 shadow-sm dark:bg-[var(--wot-dark-background2)]">
      <view class="mb-2 flex items-center justify-between">
        <text class="text-4 font-semibold wot-text-text-main">
          录入状态
        </text>
        <text class="text-3 wot-text-text-secondary">
          {{ loading ? '加载中...' : `${statusText} / 最多 ${MAX_FACES} 张` }}
        </text>
      </view>
      <view class="mb-3 text-3 wot-text-text-secondary">
        请按左侧45度、正脸、右侧45度各拍一张，光线充足，单张仅含本人一张脸。
      </view>
      <view class="face-grid">
        <view
          v-for="(slot, index) in slots"
          :key="slot.key"
          class="face-slot"
        >
          <view
            class="preview-box mb-2 flex items-center justify-center overflow-hidden rounded-2"
            @click="handleSlotClick(index)"
          >
            <image
              class="h-full w-full"
              :class="{ 'guide-img': !slot.src }"
              :src="slot.src || slot.guide"
              :mode="slot.src ? 'aspectFill' : 'aspectFit'"
            />
            <view class="action-mask">
              <text class="text-3 text-white">
                {{ slot.uploading ? '上传中...' : (slot.src ? '点击重拍' : '点击拍摄') }}
              </text>
            </view>
          </view>
          <view class="flex flex-col items-center">
            <text class="text-3.5 font-medium wot-text-text-main">
              {{ slot.title }}
            </text>
            <text class="text-3 wot-text-text-secondary">
              {{ slot.hint }}
            </text>
          </view>
        </view>
      </view>
    </view>

    <view
      v-if="status.enrolled"
      class="flex items-center justify-center rounded-2 bg-white shadow-sm dark:bg-[var(--wot-dark-background2)]"
      style="height: 48px"
      @click="handleClear"
    >
      <text class="text-4 text-red-500">
        清除已录人脸
      </text>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.face-grid {
  display: flex;
  gap: 12px;
}

.face-slot {
  flex: 1;
  min-width: 0;
}

.preview-box {
  position: relative;
  width: 100%;
  height: 180px;
  background: var(--wot-color-bg, #f5f5f5);
  border: 1px solid var(--wot-color-border-light, #eee);
}

.guide-img {
  opacity: 0.92;
}

.action-mask {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  padding: 4px 0;
  background: rgba(0, 0, 0, 0.42);
  text-align: center;
}

.dark .preview-box {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.12);
}
</style>
