<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { User } from '@/types/system/user'
import type { SignatureResult } from '@wot-ui/ui/components/wd-signature/types'
import { pause } from '@wot-ui/ui/common/util'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useAuthStore } from '@/store/authStore'
import http from '@/utils/request'

definePage({
  name: 'userSignature',
  style: {
    navigationBarTitleText: '电子签名',
  },
})

const toast = useGlobalToast()
const authStore = useAuthStore()
const height = ref(0)
const width = ref(0)
const inited = ref(false)
const saving = ref(false)

onMounted(() => {
  const { windowWidth, windowHeight } = uni.getSystemInfoSync()
  width.value = windowWidth - 48
  height.value = windowHeight - 48

  pause(100).then(() => {
    inited.value = true
  })
})

async function handleConfirm(result: SignatureResult) {
  if (saving.value)
    return
  if (!result?.success || !result.tempFilePath) {
    toast.show('请先完成签名')
    return
  }
  saving.value = true
  try {
    const uploadRes: any = await http.upload('/common/upload', result.tempFilePath, 'file', {
      timeout: 60000,
    })
    const url = uploadRes?.url || uploadRes?.data?.url
    if (uploadRes?.code !== 200 || !url) {
      toast.error(uploadRes?.msg || '签名上传失败')
      return
    }
    const saveRes = await http.put<ApiResult<User>>('/user/signature', { signature: url })
    if (saveRes?.code !== 200) {
      toast.error(saveRes?.msg || '保存失败')
      return
    }
    if (saveRes.data)
      authStore.setUser(saveRes.data)
    toast.success(saveRes.msg || '签名已保存')
    setTimeout(() => {
      uni.navigateBack()
    }, 400)
  }
  catch (e: any) {
    toast.error(e?.message || e?.msg || '保存失败')
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <view class="landscape-signature">
    <wd-signature
      v-if="inited"
      :height="height"
      :width="width"
      enable-history
      pressure
      background-color="#f5f5f5"
      @confirm="handleConfirm"
    >
      <template #footer="{ clear, confirm, restore, revoke, canUndo, canRedo }">
        <view class="custom-actions">
          <view class="button-group">
            <wd-button size="small" plain :disabled="!canUndo || saving" @click="revoke">
              撤回
            </wd-button>
            <wd-button size="small" plain :disabled="!canRedo || saving" @click="restore">
              恢复
            </wd-button>
            <wd-button size="small" plain :disabled="saving" @click="clear">
              清除
            </wd-button>
            <wd-button size="small" type="primary" :disabled="saving" :loading="saving" @click="confirm">
              完成
            </wd-button>
          </view>
        </view>
      </template>
    </wd-signature>
  </view>
</template>

<style lang="scss" scoped>
.landscape-signature {
  height: 100vh;
  // #ifdef H5
  height: calc(100vh - 44px);
  // #endif
  background: #fff;
  position: relative;
  padding: 24px 0;
  padding-left: 48px;
  box-sizing: border-box;

  .custom-actions {
    position: fixed;
    left: 0;
    top: 50%;
    width: 48px;
    transform: translateY(-50%) rotate(90deg);
    transform-origin: center;
    z-index: 10;

    .button-group {
      display: flex;
      flex-direction: row;
      gap: 12px;
      white-space: nowrap;
      width: max-content;
      transform: translateX(-50%);
    }
  }
}
</style>
