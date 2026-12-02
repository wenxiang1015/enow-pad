<script setup lang="ts">
import type { ImageMode } from '@wot-ui/ui/components/wd-img/types'
import type { UploadFileType } from '@wot-ui/ui/components/wd-upload/types'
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

/** 与 PC ImageUpload 对齐：逗号分隔 URL 字符串 */
const modelValue = defineModel<string>({ default: '' })
const uploadFileList = ref<any[]>([])
let syncingFromModel = false

const isOssUrl = (url?: string) => {
  if (!url || typeof url !== 'string')
    return false
  const value = url.trim()
  if (!value || /^(?:blob:|file:|data:)/i.test(value))
    return false
  return /^https?:\/\//i.test(value)
}

const parseUrls = (value?: string | null): string[] => {
  if (value == null)
    return []
  const text = String(value).trim()
  if (!text)
    return []
  return text
    .split(',')
    .map(url => url.trim())
    .filter(isOssUrl)
}

const listToString = (urls: string[]) =>
  urls.filter(isOssUrl).join(',')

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

const toUploadItem = (url: string, index: number) => ({
  uid: Date.now() + index,
  name: url.split('/').pop() || `image-${index + 1}`,
  url,
  status: 'success',
  percent: 100,
})

const hasUnfinishedUpload = (list = uploadFileList.value) =>
  list.some((item) => {
    const status = item?.status
    return status === 'pending' || status === 'loading'
  })

const syncUploadListFromModel = (value?: string | null) => {
  const urls = parseUrls(value)
  const current = (uploadFileList.value || [])
    .map(extractOssUrl)
    .filter(Boolean)
  if (current.length === urls.length && current.every((url, i) => url === urls[i]))
    return
  uploadFileList.value = urls.map((url, index) => toUploadItem(url, index))
}

const syncModelFromUpload = (list: any[]) => {
  const next = listToString(
    (list || [])
      .map(extractOssUrl)
      .filter(Boolean),
  )
  const prev = listToString(parseUrls(modelValue.value))
  if (prev === next)
    return

  syncingFromModel = true
  modelValue.value = next
  nextTick(() => {
    syncingFromModel = false
  })
}

watch(
  modelValue,
  (value) => {
    if (syncingFromModel)
      return
    if (hasUnfinishedUpload())
      return
    syncUploadListFromModel(value)
  },
  { immediate: true },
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
    if (data?.code !== 200 || !isOssUrl(ossUrl)) {
      options.onError(
        { message: data?.msg || '上传失败：未返回 OSS 地址' },
        file,
        formData,
      )
      return
    }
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
