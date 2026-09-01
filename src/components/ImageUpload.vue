<script setup lang="ts">
import type { ImageMode } from '@wot-ui/ui/components/wd-img/types'
import type { UploadFileType } from '@wot-ui/ui/components/wd-upload/types'
import type { SimpleFileItem } from '@/types/common/simpleFileItem'
import type { UploadExtraConfig } from '@/utils/request'
import http from '@/utils/request'

interface Props {
  action?: string
  accept?: UploadFileType
  imageMode?: ImageMode
  name?: string
  successStatus?: number[]
  timeout?: number
  headers?: Record<string, string>
  formData?: Record<string, any>
  multiple?: boolean
  limit?: number
}

const props = withDefaults(defineProps<Props>(), {
  action: '/common/upload',
  accept: 'image',
  imageMode: 'aspectFill',
  name: 'file',
  successStatus: () => [200],
  headers: () => ({}),
  formData: () => ({}),
  multiple: true,
})

const fileList = defineModel<SimpleFileItem[]>({ default: () => [] })
/** 内部预览列表可临时保留本地路径；对外 v-model 只同步 OSS 地址 */
const uploadFileList = ref<any[]>([])
let syncingFromModel = false

/** 必须是可访问的 http(s) OSS 地址，拒绝 blob / file 等本地地址 */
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

const extractOssUrl = (item: any): string => {
  const candidates = [
    item?.response?.url,
    item?.response?.data?.url,
    item?.url,
  ]
  for (const candidate of candidates) {
    if (isOssUrl(candidate))
      return String(candidate).trim()
  }
  return ''
}

const toUploadItem = (item: SimpleFileItem, index: number) => ({
  uid: Date.now() + index,
  name: item.name || `image-${index + 1}`,
  url: item.url,
  status: 'success',
  percent: 100,
})

const hasUnfinishedUpload = (list = uploadFileList.value) =>
  list.some((item) => {
    const status = item?.status
    return status === 'pending' || status === 'loading'
  })

const syncUploadListFromModel = (list: SimpleFileItem[]) => {
  uploadFileList.value = (list || [])
    .filter(item => isOssUrl(item?.url))
    .map((item, index) => toUploadItem(item, index))
}

const syncModelFromUpload = (list: any[]) => {
  const next = (list || [])
    .map((item, index) => {
      const url = extractOssUrl(item)
      if (!url)
        return null
      return {
        name: item?.name || `image-${index + 1}`,
        url,
      } as SimpleFileItem
    })
    .filter(Boolean) as SimpleFileItem[]

  const prev = fileList.value || []
  const same
    = prev.length === next.length
      && prev.every((item, index) => item.url === next[index]?.url && item.name === next[index]?.name)
  if (same)
    return

  syncingFromModel = true
  fileList.value = next
  nextTick(() => {
    syncingFromModel = false
  })
}

watch(
  fileList,
  (list) => {
    if (syncingFromModel)
      return
    if (hasUnfinishedUpload())
      return
    syncUploadListFromModel(list || [])
  },
  { immediate: true, deep: true },
)

watch(
  uploadFileList,
  (list) => {
    syncModelFromUpload(list || [])
  },
  { deep: true },
)

const uploadMethod = async (file: any, formData: Record<string, any>, options: any) => {
  const mergedHeaders: Record<string, string> = {
    ...props.headers,
    ...(options.header || {}),
  }
  // uni.uploadFile 必须由运行时自动设置 multipart boundary，禁止外部 Content-Type
  delete mergedHeaders['Content-Type']
  delete mergedHeaders['content-type']

  const extra: UploadExtraConfig = {
    headers: mergedHeaders,
    formData: {
      ...props.formData,
      ...(formData || {}),
    },
    timeout: props.timeout ?? options.timeout ?? 60000,
    skipLoading: true,
  }

  try {
    const data: any = await http.upload(props.action!, file.url, props.name || options.name || 'file', extra)
    const ossUrl = data?.url || data?.data?.url
    // 没有拿到 OSS 地址就报错，不标记成功，避免把 blob/file 写进表单
    if (data?.code !== 200 || !isOssUrl(ossUrl)) {
      options.onError(
        { message: data?.msg || '上传失败：未返回 OSS 地址' },
        file,
        formData,
      )
      return
    }
    // 把展示地址也换成 OSS，避免界面继续用 blob
    if (file)
      file.url = ossUrl

    options.onSuccess(
      {
        data: {
          ...data,
          url: ossUrl,
        },
        statusCode: props.successStatus?.[0] ?? 200,
      },
      file,
      formData,
    )
  }
  catch (err: any) {
    options.onError(
      { message: err?.message || err?.errMsg || '上传失败' },
      file,
      formData,
    )
  }
}
</script>

<template>
  <wd-upload
    v-model:file-list="uploadFileList"
    :accept="accept"
    :image-mode="imageMode"
    :action="action"
    :success-status="successStatus"
    :upload-method="uploadMethod"
    :multiple="multiple"
    :limit="limit"
  />
</template>
