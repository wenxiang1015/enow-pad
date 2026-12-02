<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { EquipmentRepairRecord } from '@/types/production/equipmentRepairRecord'
import { onLoad } from '@dcloudio/uni-app'
import dayjs from 'dayjs'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { resolvePageQueryId } from '@/utils/pageContext'
import http from '@/utils/request'

definePage({
  name: 'equipmentRepairComplete',
  style: {
    navigationBarTitleText: '完成维修',
  },
})

const toast = useGlobalToast()
const loading = useGlobalLoading()
const btnLoading = ref(false)

const form = reactive<EquipmentRepairRecord>({
  id: undefined,
  equipmentCode: '',
  equipmentName: '',
  exceptionRecordId: undefined,
  exceptionReason: '',
  status: '0',
  repairContent: '',
  imgs: '',
  createNickName: '',
  createTime: '',
  finishNickName: '',
  finishTime: '',
})

const statusCode = computed(() => String(form.status ?? ''))
const finished = computed(() => statusCode.value === '1')
const waiting = computed(() => statusCode.value === '2')
const editable = computed(() => statusCode.value === '0')
const statusLabel = computed(() => {
  if (finished.value)
    return '已完成'
  if (waiting.value)
    return '待确认'
  return '待维修'
})

const formatDateTime = (value?: string | number) => {
  if (!value)
    return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : String(value)
}

const photoList = computed(() =>
  String(form.imgs || '')
    .split(',')
    .map(item => item.trim())
    .filter(item => /^https?:\/\//i.test(item)),
)

const previewPhoto = (index: number) => {
  if (!photoList.value.length)
    return
  uni.previewImage({
    current: photoList.value[index],
    urls: photoList.value,
  })
}

const loadDetail = async (id: number) => {
  loading.loading('加载中...')
  try {
    const res = await http.get<ApiResult<EquipmentRepairRecord>>(`/production/equipmentRepairRecord/${id}`)
    if (res.code === 200 && res.data) {
      const data = res.data
      form.id = data.id
      form.equipmentCode = data.equipmentCode || ''
      form.equipmentName = data.equipmentName || ''
      form.exceptionRecordId = data.exceptionRecordId
      form.exceptionReason = data.exceptionReason || ''
      form.status = data.status ?? '0'
      form.repairContent = data.repairContent || ''
      form.imgs = data.imgs || ''
      form.createNickName = data.createNickName || data.createBy || ''
      form.createTime = data.createTime || ''
      form.finishNickName = data.finishNickName || ''
      form.finishTime = data.finishTime || ''
    }
    else {
      toast.error(res.msg || '加载失败')
    }
  }
  finally {
    loading.close()
  }
}

const submit = async () => {
  if (!form.id || finished.value)
    return
  const repairContent = String(form.repairContent || '').trim()
  const imgs = String(form.imgs || '').trim()
  if (!repairContent) {
    toast.error('请填写维修记录')
    return
  }
  if (!imgs) {
    toast.error('请拍摄照片')
    return
  }

  btnLoading.value = true
  try {
    const res = await http.put<ApiResult<unknown>>('/production/equipmentRepairRecord/complete', {
      id: form.id,
      repairContent,
      imgs,
    })
    if (res.code === 200) {
      toast.success(waiting.value ? '已再次通知提报人' : '已通知提报人，确认后才算完成')
      uni.$emit('refreshEquipmentRepair')
      uni.navigateBack()
    }
    else {
      toast.error(res.msg || '提交失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

onLoad((options) => {
  const id = resolvePageQueryId(options as Record<string, unknown>)
  if (id)
    void loadDetail(id)
  else
    toast.error('缺少维修记录')
})
</script>

<template>
  <wd-form :model="form" :title-width="110">
    <wd-form-item title="设备编号">
      {{ form.equipmentCode || '-' }}
    </wd-form-item>
    <wd-form-item title="设备名称">
      {{ form.equipmentName || '-' }}
    </wd-form-item>
    <wd-form-item title="提报人">
      {{ form.createNickName || '-' }}
    </wd-form-item>
    <wd-form-item title="提报时间">
      {{ formatDateTime(form.createTime) }}
    </wd-form-item>
    <wd-form-item v-if="form.exceptionRecordId" title="关联异常">
      {{ form.exceptionReason || form.exceptionRecordId }}
    </wd-form-item>
    <wd-form-item title="状态">
      {{ statusLabel }}
    </wd-form-item>
    <wd-form-item v-if="waiting" title="说明">
      已通知提报人，对方在企业微信确认后才算完成
    </wd-form-item>

    <wd-form-item v-if="!editable" title="维修记录">
      {{ form.repairContent || '-' }}
    </wd-form-item>
    <wd-form-item v-else title="维修记录">
      <wd-textarea v-model="form.repairContent" placeholder="请填写维修记录" />
    </wd-form-item>

    <wd-form-item v-if="!editable" title="完成照片">
      <view v-if="photoList.length" class="photo-list">
        <image
          v-for="(url, index) in photoList"
          :key="url + index"
          class="photo-list__item"
          :src="url"
          mode="aspectFill"
          @click="previewPhoto(index)"
        />
      </view>
      <text v-else>-</text>
    </wd-form-item>
    <wd-form-item v-else title="完成照片">
      <ImageUpload v-model="form.imgs" :limit="6" />
    </wd-form-item>

    <wd-form-item v-if="waiting || finished" title="维修人">
      {{ form.finishNickName || '-' }}
    </wd-form-item>
    <wd-form-item v-if="finished" title="完成时间">
      {{ formatDateTime(form.finishTime) }}
    </wd-form-item>
  </wd-form>

  <view v-if="editable" class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submit">
      提交并通知提报人
    </wd-button>
  </view>
  <view v-else-if="waiting" class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submit">
      再次通知提报人
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.bottom-btn {
  margin-top: 40rpx;
  padding: 0 24rpx 40rpx;
}

.photo-list {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.photo-list__item {
  width: 160rpx;
  height: 160rpx;
  border-radius: 8rpx;
  background: #f5f5f5;
}
</style>
