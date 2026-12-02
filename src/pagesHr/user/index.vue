<script setup lang="ts">
import type { Options } from '@/types/common/options'
import type { FaceStatus } from '@/types/face/faceStatus'
import type { SysHrUser } from '@/types/hr/sysHrUser'
import { onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import { clearUserFace, deleteUserFaceImg, enrollUserFace, getUserFaceImg, getUserFaceStatus, previewUserFaces, toFaceDataUrl } from '@/api/face'
import { listHrUser } from '@/api/hr/user'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useIsLandscape } from '@/composables/useIsLandscape'
import { getOptionsLabel, previewImg } from '@/utils/tools'
import guideFront from '@/static/face/guide-front.jpg'
import guideLeft from '@/static/face/guide-left.jpg'
import guideRight from '@/static/face/guide-right.jpg'

definePage({
  name: 'pagesHrUser',
  style: {
    navigationBarTitleText: '人员信息',
    enablePullDownRefresh: true,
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

interface FaceCell {
  loaded: boolean
  count: number
  src: string
}

const MAX_FACES = 3
const toast = useGlobalToast()
const { isLandscape } = useIsLandscape()
const yesNoOptions: Options[] = [
  { label: '有', value: '1' },
  { label: '无', value: '0' },
]

const loading = ref(false)
const showSearch = ref(true)
const showFacePicker = ref(false)
const showSignaturePicker = ref(false)
const showFace = ref(false)
const faceLoading = ref(false)
const total = ref(0)
const dataArray = ref<SysHrUser[]>([])
const editingUser = ref<SysHrUser>()
const faceCells = reactive<Record<number, FaceCell>>({})

const queryParams = reactive({
  pageNum: 1,
  pageSize: 10,
  nickName: '',
  workUserId: '',
  userCode: '',
  phonenumber: '',
  hasFace: '',
  hasSignature: '',
})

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

const displayText = (value?: string) => {
  const text = String(value || '').trim()
  return text || '-'
}

const faceSrc = (row: SysHrUser) => {
  const userId = row.userId
  if (!userId)
    return ''
  return faceCells[userId]?.src || ''
}

const signatureSrc = (row: SysHrUser) => String(row.signature || '').trim()

const previewSignature = (row: SysHrUser) => {
  const src = signatureSrc(row)
  if (src)
    previewImg(src)
}

const faceStateText = (row: SysHrUser) => {
  const userId = row.userId
  if (!userId)
    return '-'
  const cell = faceCells[userId]
  if (!cell?.loaded)
    return '加载中'
  if ((cell.count || 0) > 0)
    return '已录入'
  return '未录入'
}

const resetSlots = () => {
  slots.forEach((slot) => {
    slot.imageId = ''
    slot.src = ''
    slot.uploading = false
  })
}

const applyStatus = (data?: FaceStatus) => {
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

const syncFaceCell = () => {
  const userId = editingUser.value?.userId
  if (!userId)
    return
  const shown = slots.find(slot => slot.src)
  faceCells[userId] = {
    loaded: true,
    count: status.count || 0,
    src: shown?.src || '',
  }
}

const loadMissingThumbs = async (userId: number) => {
  const missing = slots.filter(slot => slot.imageId && !slot.src)
  if (!missing.length)
    return
  await Promise.allSettled(missing.map(async (slot) => {
    slot.src = await getUserFaceImg(userId, slot.imageId)
  }))
}

const loadFacePreviews = async (rows: SysHrUser[]) => {
  const userIds = rows.map(row => row.userId).filter((id): id is number => !!id)
  if (!userIds.length)
    return
  try {
    const res = await previewUserFaces(userIds)
    const list = res?.code === 200 ? (res.data || []) : []
    const found = new Set<number>()
    list.forEach((item) => {
      if (!item?.userId)
        return
      found.add(item.userId)
      faceCells[item.userId] = {
        loaded: true,
        count: item.count || 0,
        src: toFaceDataUrl(item.imgBase64),
      }
    })
    userIds.forEach((userId) => {
      if (!found.has(userId)) {
        faceCells[userId] = { loaded: true, count: 0, src: '' }
      }
    })
  }
  catch {
    userIds.forEach((userId) => {
      if (!faceCells[userId])
        faceCells[userId] = { loaded: true, count: 0, src: '' }
    })
  }
}

const getList = async () => {
  loading.value = true
  try {
    const query: {
      pageNum: number
      pageSize: number
      nickName: string
      workUserId: string
      userCode: string
      phonenumber: string
      hasFace?: string
      hasSignature?: string
    } = {
      pageNum: queryParams.pageNum,
      pageSize: queryParams.pageSize,
      nickName: queryParams.nickName.trim(),
      workUserId: queryParams.workUserId.trim(),
      userCode: queryParams.userCode.trim(),
      phonenumber: queryParams.phonenumber.trim(),
    }
    if (queryParams.hasFace === '1' || queryParams.hasFace === '0')
      query.hasFace = queryParams.hasFace
    if (queryParams.hasSignature === '1' || queryParams.hasSignature === '0')
      query.hasSignature = queryParams.hasSignature
    const res = await listHrUser(query)
    dataArray.value = (res?.rows ?? []) as SysHrUser[]
    total.value = res?.total ?? 0
    void loadFacePreviews(dataArray.value)
  }
  finally {
    loading.value = false
  }
}

const handleQuery = async () => {
  queryParams.pageNum = 1
  await getList()
}

const resetQuery = async () => {
  queryParams.nickName = ''
  queryParams.workUserId = ''
  queryParams.userCode = ''
  queryParams.phonenumber = ''
  queryParams.hasFace = ''
  queryParams.hasSignature = ''
  await handleQuery()
}

const pageChange = async (e: { value: number }) => {
  queryParams.pageNum = e.value
  await getList()
}

const loadEditor = async (userId: number) => {
  faceLoading.value = true
  try {
    const res = await getUserFaceStatus(userId)
    if (res?.code === 200 && res.data) {
      applyStatus(res.data)
      await loadMissingThumbs(userId)
      syncFaceCell()
      return
    }
    toast.error(res?.msg || '获取人脸照片失败')
  }
  catch (error: any) {
    toast.error(error?.message || error?.msg || '获取人脸照片失败')
  }
  finally {
    faceLoading.value = false
  }
}

const openFace = async (row: SysHrUser) => {
  if (!row.userId)
    return
  editingUser.value = row
  resetSlots()
  status.enrolled = false
  status.count = 0
  status.imageIds = []
  showFace.value = true
  await loadEditor(row.userId)
}

const takePhoto = (index: number) => {
  const userId = editingUser.value?.userId
  const slot = slots[index]
  if (!userId || !slot || slot.uploading)
    return
  const isRetake = !!(slot.imageId || slot.src)
  if (!isRetake && (status.count || 0) >= MAX_FACES) {
    toast.show(`最多录入 ${MAX_FACES} 张，请先清除后重录`)
    return
  }
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['camera', 'album'],
    success: (res) => {
      const path = res.tempFilePaths?.[0]
      if (path)
        confirmEnroll(index, path)
    },
    fail: (err) => {
      if (String(err?.errMsg || '').includes('cancel'))
        return
      toast.error('打开相册或相机失败')
    },
  })
}

const confirmEnroll = async (index: number, filePath: string) => {
  const userId = editingUser.value?.userId
  const slot = slots[index]
  if (!userId || !slot)
    return
  const oldImageId = slot.imageId
  const oldSrc = slot.src
  slot.uploading = true
  slot.src = filePath
  try {
    const res = await enrollUserFace(userId, filePath)
    if (res?.code !== 200) {
      slot.src = oldSrc
      toast.error(res?.msg || '录入失败')
      return
    }
    slot.imageId = res.data?.imageId || slot.imageId
    if (oldImageId) {
      try {
        await deleteUserFaceImg(userId, oldImageId)
      }
      catch {
        // 新照片已录入，旧照片删除失败不影响当前回显
      }
    }
    toast.success(oldImageId ? `${slot.title}已更新` : (res.msg || `${slot.title}录入成功`))
    await loadEditor(userId)
  }
  catch (error: any) {
    slot.src = oldSrc
    toast.error(error?.message || error?.msg || '录入失败')
  }
  finally {
    slot.uploading = false
  }
}

const handleClear = () => {
  const userId = editingUser.value?.userId
  if (!userId)
    return
  uni.showModal({
    title: '提示',
    content: '确定清除该员工已录入的人脸吗？清除后需重新拍摄或上传。',
    success: async (res) => {
      if (!res.confirm)
        return
      try {
        const result = await clearUserFace(userId)
        if (result?.code !== 200) {
          toast.error(result?.msg || '清除失败')
          return
        }
        status.enrolled = false
        status.count = 0
        status.imageIds = []
        resetSlots()
        syncFaceCell()
        toast.success(result.msg || '已清除')
      }
      catch (error: any) {
        toast.error(error?.message || error?.msg || '清除失败')
      }
    },
  })
}

onShow(() => {
  void getList()
})

onPullDownRefresh(async () => {
  await getList()
  uni.stopPullDownRefresh()
})
</script>

<template>
  <view class="box-border px-3 py-3">
    <view class="show_search_row">
      <view class="text-3 wot-text-text-auxiliary">
        在职员工
      </view>
      <wd-button size="small" plain @click="showSearch = !showSearch">
        {{ showSearch ? '收起筛选' : '展开筛选' }}
      </wd-button>
    </view>

    <wd-form v-if="showSearch" class="search-form" :model="queryParams" :title-width="120">
      <view class="search-form__grid" :class="{ 'is-landscape': isLandscape }">
        <wd-form-item title="姓名">
          <wd-input v-model="queryParams.nickName" clearable placeholder="请输入姓名" @confirm="handleQuery" />
        </wd-form-item>
        <wd-form-item title="企业微信账号">
          <wd-input v-model="queryParams.workUserId" clearable placeholder="请输入企业微信账号" @confirm="handleQuery" />
        </wd-form-item>
        <wd-form-item title="编号">
          <wd-input v-model="queryParams.userCode" clearable placeholder="请输入编号" @confirm="handleQuery" />
        </wd-form-item>
        <wd-form-item title="手机号码">
          <wd-input v-model="queryParams.phonenumber" clearable placeholder="请输入手机号码" @confirm="handleQuery" />
        </wd-form-item>
        <wd-form-item
          title="人脸"
          placeholder="请选择"
          :value="getOptionsLabel(yesNoOptions, queryParams.hasFace)"
          is-link
          @click="showFacePicker = true"
        />
        <wd-form-item
          title="签字"
          placeholder="请选择"
          :value="getOptionsLabel(yesNoOptions, queryParams.hasSignature)"
          is-link
          @click="showSignaturePicker = true"
        />
      </view>
      <view class="search-form__actions">
        <wd-button size="small" @click="resetQuery">
          重置
        </wd-button>
        <wd-button size="small" @click="handleQuery">
          查询
        </wd-button>
      </view>
    </wd-form>

    <wd-table :data="dataArray">
      <wd-table-column prop="nickName" label="姓名" fixed align="center" :width="120">
        <template #value="{ row }">
          {{ displayText(row.nickName) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="workUserId" label="企业微信账号" align="center" :width="160">
        <template #value="{ row }">
          {{ displayText(row.workUserId) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="userCode" label="编号" align="center" :width="160">
        <template #value="{ row }">
          {{ displayText(row.userCode) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="phonenumber" label="手机号码" align="center" :width="150">
        <template #value="{ row }">
          {{ displayText(row.phonenumber) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="userId" label="人脸照片" align="center" :width="140">
        <template #value="{ row }">
          <view class="face-cell" @click="openFace(row)">
            <image v-if="faceSrc(row)" class="face-thumb" :src="faceSrc(row)" mode="aspectFill" />
            <text v-else class="face-cell__state">
              {{ faceStateText(row) }}
            </text>
            <text class="face-cell__action">
              {{ faceSrc(row) ? '修改' : '录入' }}
            </text>
          </view>
        </template>
      </wd-table-column>
      <wd-table-column prop="signature" label="手签" align="center" :width="140">
        <template #value="{ row }">
          <view class="sign-cell" @click="previewSignature(row)">
            <image v-if="signatureSrc(row)" class="sign-thumb" :src="signatureSrc(row)" mode="aspectFit" />
            <text v-else class="face-cell__state">
              无
            </text>
          </view>
        </template>
      </wd-table-column>
    </wd-table>

    <wd-pagination v-model="queryParams.pageNum" :total="total" :page-size="queryParams.pageSize" @change="pageChange" />

    <wd-select-picker
      v-model="queryParams.hasFace"
      v-model:visible="showFacePicker"
      title="人脸"
      type="radio"
      :columns="yesNoOptions"
    />
    <wd-select-picker
      v-model="queryParams.hasSignature"
      v-model:visible="showSignaturePicker"
      title="签字"
      type="radio"
      :columns="yesNoOptions"
    />

    <wd-popup v-model="showFace" position="center" closable custom-style="border-radius: 16px; width: 720px; max-width: 92vw;">
      <view class="face-popup">
        <view class="face-popup__title">
          {{ displayText(editingUser?.nickName) }} 的人脸照片
        </view>
        <view class="face-popup__meta">
          {{ displayText(editingUser?.userCode) }} · {{ displayText(editingUser?.workUserId) }}
        </view>
        <view class="mb-3 text-3 wot-text-text-secondary">
          {{ faceLoading ? '加载中...' : `${statusText} / 最多 ${MAX_FACES} 张` }}。可拍摄或从相册上传，点击已有照片可替换。
        </view>
        <view class="face-grid">
          <view v-for="(slot, index) in slots" :key="slot.key" class="face-slot">
            <view class="preview-box" @click="takePhoto(index)">
              <image
                class="h-full w-full"
                :class="{ 'guide-img': !slot.src }"
                :src="slot.src || slot.guide"
                :mode="slot.src ? 'aspectFill' : 'aspectFit'"
              />
              <view class="action-mask">
                <text class="text-3 text-white">
                  {{ slot.uploading ? '上传中...' : (slot.src ? '点击替换' : '点击上传') }}
                </text>
              </view>
            </view>
            <text class="face-slot__title">
              {{ slot.title }}
            </text>
            <text class="face-slot__hint">
              {{ slot.hint }}
            </text>
          </view>
        </view>
        <view v-if="status.enrolled" class="face-popup__clear" @click="handleClear">
          清除已录人脸
        </view>
      </view>
    </wd-popup>
  </view>
</template>

<style lang="scss" scoped>
.show_search_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  margin-bottom: 12rpx;
}

.face-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 64px;
}

.face-thumb {
  width: 44px;
  height: 44px;
  border-radius: 8px;
  background: #f2f3f5;
}

.face-cell__state {
  font-size: 12px;
  color: var(--wot-color-text-secondary, #969799);
}

.face-cell__action {
  font-size: 12px;
  color: var(--wot-color-theme, #4d80f0);
}

.sign-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 64px;
}

.sign-thumb {
  width: 96px;
  height: 40px;
  background: #f5f5f5;
  border-radius: 6px;
}

.face-popup {
  padding: 20px 20px 16px;
}

.face-popup__title {
  font-size: 18px;
  font-weight: 600;
}

.face-popup__meta {
  margin: 6px 0 10px;
  font-size: 13px;
  color: var(--wot-color-text-secondary, #969799);
}

.face-grid {
  display: flex;
  gap: 12px;
}

.face-slot {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.preview-box {
  position: relative;
  width: 100%;
  height: 160px;
  overflow: hidden;
  border: 1px solid var(--wot-color-border-light, #eee);
  border-radius: 12px;
  background: var(--wot-color-bg, #f5f5f5);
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

.face-slot__title {
  margin-top: 8px;
  font-size: 14px;
  font-weight: 500;
}

.face-slot__hint {
  font-size: 12px;
  color: var(--wot-color-text-secondary, #969799);
}

.face-popup__clear {
  margin-top: 16px;
  height: 44px;
  border-radius: 12px;
  background: #fff1f0;
  color: #ee0a24;
  font-size: 15px;
  line-height: 44px;
  text-align: center;
}
</style>
