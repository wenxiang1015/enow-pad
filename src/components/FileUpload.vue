<script setup lang="ts">
import type { SimpleFileItem } from '@/types/common/simpleFileItem'
import type { UploadExtraConfig } from '@/utils/request'
import dayjs from 'dayjs'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useAuthStore } from '@/store/authStore'
import { chooseLocalFiles, isChooseLocalFileCanceled } from '@/utils/chooseLocalFile'
import http from '@/utils/request'

interface Props {
  action?: string
  name?: string
  headers?: Record<string, string>
  formData?: Record<string, any>
  multiple?: boolean
  limit?: number
  /** 后缀过滤，如 ['.pdf', '.doc', '.docx', '.xls', '.xlsx'] */
  extension?: string[]
  disabled?: boolean
  readonly?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  action: '/common/upload',
  name: 'file',
  headers: () => ({}),
  formData: () => ({}),
  multiple: true,
  limit: 9,
  extension: () => ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.zip', '.rar'],
  disabled: false,
  readonly: false,
})

const fileList = defineModel<SimpleFileItem[]>({ default: () => [] })
const toast = useGlobalToast()
const uploading = ref(false)

const formatNow = () => dayjs().format('YYYY-MM-DD HH:mm:ss')

const getCreateBy = () => {
  try {
    const { user } = useAuthStore()
    return user?.nickName || user?.userName || ''
  }
  catch {
    return ''
  }
}

const isOssUrl = (url?: string) => {
  if (!url || typeof url !== 'string')
    return false
  const value = url.trim()
  if (!value)
    return false
  if (/^(?:blob:|file:|data:)/i.test(value))
    return false
  return /^https?:\/\//i.test(value)
}

const formatSize = (size?: number) => {
  const value = Number(size || 0)
  if (!value)
    return ''
  if (value < 1024)
    return `${value}B`
  if (value < 1024 * 1024)
    return `${(value / 1024).toFixed(1)}KB`
  return `${(value / 1024 / 1024).toFixed(1)}MB`
}

const remainCount = computed(() => {
  if (!props.limit)
    return 9
  return Math.max(props.limit - (fileList.value?.length || 0), 0)
})

const canUpload = computed(() =>
  !props.disabled && !props.readonly && !uploading.value && remainCount.value > 0,
)

const buildFileItem = (payload: {
  name: string
  url: string
  size?: number
  createdTime?: string
  createBy?: string
}): SimpleFileItem => ({
  name: payload.name,
  url: payload.url,
  size: Number(payload.size || 0),
  state: 0,
  remark: '',
  createdTime: payload.createdTime || formatNow(),
  createBy: payload.createBy || getCreateBy(),
  uid: Date.now() + Math.floor(Math.random() * 1000),
  status: 'success',
})

const uploadOne = async (local: { path: string, name: string, size: number }) => {
  const extra: UploadExtraConfig = {
    headers: { ...props.headers },
    formData: { ...props.formData },
    timeout: 120000,
    skipLoading: true,
  }
  delete extra.headers?.['Content-Type']
  delete extra.headers?.['content-type']

  const data: any = await http.upload(props.action!, local.path, props.name || 'file', extra)
  const ossUrl = data?.url || data?.data?.url
  if (data?.code !== 200 || !isOssUrl(ossUrl))
    throw new Error(data?.msg || `上传失败：${local.name}`)

  return buildFileItem({
    name: data?.fileName || local.name,
    url: String(ossUrl).trim(),
    size: Number(data?.fileSize ?? local.size ?? 0),
    createdTime: data?.createdTime,
    createBy: data?.createBy,
  })
}

const handleChoose = async () => {
  if (!canUpload.value)
    return

  const count = props.multiple ? remainCount.value : 1
  try {
    uploading.value = true
    const picked = await chooseLocalFiles({
      count,
      extension: props.extension,
    })
    if (!picked.length)
      return

    const nextItems: SimpleFileItem[] = []
    for (const item of picked.slice(0, count)) {
      nextItems.push(await uploadOne(item))
    }
    fileList.value = [...(fileList.value || []), ...nextItems]
    toast.success(`已上传 ${nextItems.length} 个文件`)
  }
  catch (err) {
    if (isChooseLocalFileCanceled(err))
      return
    toast.error((err as any)?.message || (err as any)?.errMsg || '上传失败')
  }
  finally {
    uploading.value = false
  }
}

const handleRemove = (index: number) => {
  if (props.disabled || props.readonly)
    return
  const next = [...(fileList.value || [])]
  next.splice(index, 1)
  fileList.value = next
}

const handlePreview = (file: SimpleFileItem) => {
  if (!file?.url)
    return
  // #ifdef H5
  window.open(file.url, '_blank')
  // #endif
  // #ifndef H5
  uni.downloadFile({
    url: file.url,
    success: (res) => {
      if (res.statusCode !== 200) {
        toast.error('打开文件失败')
        return
      }
      uni.openDocument({
        filePath: res.tempFilePath,
        showMenu: true,
        fail: () => toast.error('当前设备无法预览该文件'),
      })
    },
    fail: () => toast.error('下载文件失败'),
  })
  // #endif
}
</script>

<template>
  <view class="file-upload">
    <view v-if="!readonly" class="file-upload__actions">
      <wd-button
        size="small"
        type="primary"
        :loading="uploading"
        :disabled="!canUpload"
        @click="handleChoose"
      >
        选取文件
      </wd-button>
      <text class="file-upload__tip">
        支持报告等附件（PDF/Office 等），非图片相册
      </text>
    </view>

    <view v-if="!(fileList && fileList.length)" class="file-upload__empty">
      暂无附件
    </view>

    <view v-else class="file-upload__list">
      <view
        v-for="(file, index) in fileList"
        :key="file.uid || file.url || index"
        class="file-upload__item"
      >
        <view class="file-upload__meta" @click="handlePreview(file)">
          <text class="file-upload__name">
            {{ file.name || file.url }}
          </text>
          <text v-if="file.size" class="file-upload__size">
            {{ formatSize(file.size) }}
          </text>
          <text v-if="file.createBy || file.createdTime" class="file-upload__extra">
            {{ [file.createBy, file.createdTime].filter(Boolean).join(' · ') }}
          </text>
        </view>
        <wd-button
          v-if="!readonly && !disabled"
          size="small"
          type="text"
          @click="handleRemove(index)"
        >
          删除
        </wd-button>
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
.file-upload {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.file-upload__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.file-upload__tip {
  color: var(--wot-text-secondary, #999);
  font-size: 12px;
}

.file-upload__empty {
  padding: 16px 0;
  color: var(--wot-text-secondary, #999);
  font-size: 13px;
}

.file-upload__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.file-upload__item {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--wot-color-bg, #f7f8fa);
}

.file-upload__meta {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.file-upload__name {
  overflow: hidden;
  color: var(--wot-color-theme, #4d80f0);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-upload__size,
.file-upload__extra {
  color: var(--wot-text-secondary, #999);
  font-size: 12px;
}
</style>