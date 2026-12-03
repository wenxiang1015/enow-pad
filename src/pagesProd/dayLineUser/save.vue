<script setup lang="ts">
import type { SysUserOption } from '@/composables/useSysUserList'
import type { ApiResult } from '@/types/common/apiResult'
import type { Options } from '@/types/common/options'
import type { FaceRecognizedUser } from '@/types/face/faceStatus'
import type { MesDayLineUser, MesDayLineUserGroup, MesDayLineUserPerson } from '@/types/production/mesDayLineUser'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { recognizeFaces } from '@/api/face'
import { addDayLineUser, getDayLineUser, getLatestDayLineUser, updateDayLineUser } from '@/api/production/dayLineUser'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { useSysUserList } from '@/composables/useSysUserList'
import { useAuthStore } from '@/store/authStore'
import {
  createEmptyDayLineUserGroup,
  parseMesDayLineUserJson,
  stringifyMesDayLineUserJson,
} from '@/types/production/mesDayLineUser'
import { resolvePageQueryId } from '@/utils/pageContext'
import http from '@/utils/request'
import { scanCode } from '@/utils/scanCode'
import { formatDateParam, getOptionsLabel, inferWorkShiftFromNow, toDatePickerValue } from '@/utils/tools'

definePage({
  name: 'dayLineUserSave',
  style: {
    navigationBarTitleText: '每日产线人员名单',
  },
})

interface LaborDateUser {
  productionCode?: string
  userCode?: string
  userName?: string
}

const toast = useGlobalToast()
const loading = useGlobalLoading()
const authStore = useAuthStore()
const { list: sysUserList, options: sysUserOptions, load: loadSysUsers } = useSysUserList()

const btnLoading = ref(false)
const copyingLast = ref(false)
const scanning = ref(false)
const showTypePicker = ref(false)
const showUserPicker = ref(false)
const showWorkDatePicker = ref(false)
const showSailingsPicker = ref(false)
const showLeaderPicker = ref(false)
const showRenamePopup = ref(false)
const showSectionPicker = ref(false)
const renameInput = ref('')
const activeIndex = ref(0)
const typePickerValue = ref('0')
const userPickerValue = ref('')
const sectionPickerValue = ref('')

/** 待分组用 -1 标识，不进入 userJson */
const POOL_INDEX = -1
const POOL_LABEL = '待分组'

/** 分组列表：与 userJson 结构一致 [{ label, section, array }] */
const groups = ref<MesDayLineUserGroup[]>([createEmptyDayLineUserGroup()])
/** 扫脸/扫码后尚未拖入分组的人员，只在当前页面暂存，提交时不落库 */
const pool = ref<MesDayLineUserPerson[]>([])
/** 当前选中的分组下标 */
const activeGroupIndex = ref(0)
/** 类型、工号选择器正在编辑的位置，待分组为 -1 */
const pickerGroupIndex = ref(0)

const form = reactive<MesDayLineUser>({
  id: undefined,
  userCode: '',
  userJson: '',
  workDate: '',
  sailings: '',
  remark: '',
})

const laborUserList = ref<LaborDateUser[]>([])

const typeOptions: Options[] = [
  { label: '正式', value: '0' },
  { label: '劳务', value: '1' },
]

const sailingsOptions: Options[] = [
  { label: '白班', value: '0' },
  { label: '晚班', value: '1' },
]

/** 工段：label 中文，value 拼音首字母大写（与进站工时一致） */
const sectionOptions: Options[] = [
  { label: '包装', value: 'BZ' },
  { label: '灌装', value: 'GZ' },
  { label: '称量', value: 'CL' },
  { label: '配制', value: 'PZ' },
  { label: '预处理', value: 'YCL' },
]

const workDateText = computed(() => formatDateParam(form.workDate) || '')
/** picker 需要时间戳，打开时才能定位到当前已选日期 */
const workDatePickerValue = computed({
  get: (): string | number => toDatePickerValue(form.workDate),
  set: (value: string | number | (string | number)[]) => {
    const raw = Array.isArray(value) ? value[0] : value
    form.workDate = formatDateParam(raw)
  },
})
const sailingsLabel = computed(() => getOptionsLabel(sailingsOptions, String(form.sailings ?? '')) || '-')
const leaderLabel = computed(() => {
  const code = String(form.userCode || '').trim()
  if (!code)
    return ''
  const opt = sysUserOptions.value.find(item => String(item.value) === code)
  return opt?.label || code
})

const activeGroup = computed(() => {
  return groups.value[activeGroupIndex.value] || groups.value[0]
})

/** 当前组人员列表 */
const personArray = computed({
  get: (): MesDayLineUserPerson[] => activeGroup.value?.array || [],
  set: (list: MesDayLineUserPerson[]) => {
    const idx = activeGroupIndex.value
    if (!groups.value[idx])
      return
    groups.value = groups.value.map((g, i) => (i === idx ? { ...g, array: list } : g))
  },
})

const typeLabel = (type?: string | null) => {
  const opt = typeOptions.find(item => String(item.value) === String(type))
  return opt?.label || '请选择'
}

const sectionLabel = (val?: string | null) => {
  if (!val)
    return ''
  return getOptionsLabel(sectionOptions, String(val)) || String(val)
}

function unwrapList<T>(res: T[] | ApiResult<T[]> | undefined): T[] {
  if (!res)
    return []
  return Array.isArray(res) ? res : (res.data ?? [])
}

const laborUserOptions = computed<SysUserOption[]>(() => {
  return (laborUserList.value || [])
    .map((u) => {
      const code = u.productionCode || u.userCode || ''
      return {
        value: code,
        label: code ? `${code} ${u.userName || ''}` : (u.userName || ''),
        nickName: u.userName || '',
      }
    })
    .filter(u => u.value)
})

/** 正式用工走 sys_user；劳务走当日劳务名单 */
const personPickerOptions = computed<SysUserOption[]>(() => {
  const list = pickerGroupIndex.value === POOL_INDEX
    ? pool.value
    : (groups.value[pickerGroupIndex.value]?.array || [])
  const item = list[activeIndex.value]
  if (item?.type === '1')
    return laborUserOptions.value
  return sysUserOptions.value
})

const findPersonInAllGroups = (userCode: string) => {
  const code = String(userCode || '').trim()
  const poolIndex = pool.value.findIndex(item => String(item.userCode || '') === code)
  if (poolIndex >= 0)
    return { groupIndex: POOL_INDEX, label: POOL_LABEL, index: poolIndex }
  for (let gi = 0; gi < groups.value.length; gi++) {
    const group = groups.value[gi]
    const idx = (group.array || []).findIndex(item => String(item.userCode || '') === code)
    if (idx >= 0)
      return { groupIndex: gi, label: group.label, index: idx }
  }
  return null
}

const nextGroupLabel = () => {
  let max = 0
  for (const group of groups.value) {
    const m = String(group.label).match(/^(\d+)组$/)
    if (m)
      max = Math.max(max, Number(m[1]))
  }
  return `${max + 1}组`
}

const patchActiveGroup = (patch: Partial<MesDayLineUserGroup>) => {
  const idx = activeGroupIndex.value
  if (!groups.value[idx])
    return
  groups.value = groups.value.map((g, i) => (i === idx ? { ...g, ...patch } : g))
}

const updateGroupArray = (groupIndex: number, list: MesDayLineUserPerson[]) => {
  if (!groups.value[groupIndex])
    return
  groups.value = groups.value.map((group, index) => (
    index === groupIndex ? { ...group, array: list } : group
  ))
}

const addGroup = () => {
  const label = nextGroupLabel()
  groups.value = [...groups.value, createEmptyDayLineUserGroup(label)]
  activeGroupIndex.value = groups.value.length - 1
}

const rosterHasContent = () => {
  if (groups.value.length > 1)
    return true
  const group = groups.value[0]
  if (!group)
    return false
  return Boolean(String(group.section || '').trim() || (group.array || []).length)
}

/** 把当前线长最近一次上报的分组人员带入今天的名单，日期和班次不动 */
const importLastRoster = async () => {
  if (copyingLast.value || btnLoading.value)
    return
  const userCode = String(form.userCode || '').trim()
  if (!userCode) {
    toast.error('请先选择线长')
    return
  }
  copyingLast.value = true
  try {
    const res = await getLatestDayLineUser(userCode, form.id)
    if (res.code !== 200) {
      toast.error(res.msg || '带入失败')
      return
    }
    const last = res.data
    if (!last?.userJson) {
      toast.show('没有可带入的历史名单')
      return
    }
    const nextGroups = parseMesDayLineUserJson(last.userJson)
    const personCount = nextGroups.reduce((sum, group) => sum + (group.array?.length || 0), 0)
    if (!personCount) {
      toast.show('上次名单没有人员')
      return
    }
    const dateText = formatDateParam(last.workDate) || ''
    const shiftText = getOptionsLabel(sailingsOptions, String(last.sailings ?? '')) || ''
    const sourceText = [dateText, shiftText].filter(Boolean).join(' ')
    if (rosterHasContent()) {
      const modalRes = await uni.showModal({
        title: '带入上次名单',
        content: sourceText
          ? `将用${sourceText}的人员覆盖当前名单，是否继续？`
          : '将用上次上报的人员覆盖当前名单，是否继续？',
      })
      if (!modalRes.confirm)
        return
    }
    groups.value = nextGroups
    activeGroupIndex.value = 0
    const taken = new Set(
      nextGroups.flatMap(group => (group.array || [])
        .map(item => String(item.userCode || '').trim())
        .filter(Boolean)),
    )
    if (taken.size)
      pool.value = pool.value.filter(item => !taken.has(String(item.userCode || '').trim()))
    toast.success(sourceText ? `已带入${sourceText}的名单` : '已带入上次名单')
  }
  catch (error: any) {
    toast.error(error?.message || error?.msg || '带入失败')
  }
  finally {
    copyingLast.value = false
  }
}

const removeGroup = async (index: number) => {
  if (groups.value.length <= 1) {
    toast.error('至少保留一个组')
    return
  }
  const group = groups.value[index]
  if (!group)
    return
  const count = (group.array || []).length
  if (count > 0) {
    const modalRes = await uni.showModal({
      title: '提示',
      content: `${group.label} 有 ${count} 人，确认删除该组？`,
    })
    if (!modalRes.confirm)
      return
  }
  const next = groups.value.filter((_, i) => i !== index)
  groups.value = next
  if (activeGroupIndex.value >= next.length)
    activeGroupIndex.value = next.length - 1
  else if (activeGroupIndex.value > index)
    activeGroupIndex.value -= 1
}

const openRenameGroup = (index: number) => {
  activeGroupIndex.value = index
  renameInput.value = groups.value[index]?.label || ''
  showRenamePopup.value = true
}

const confirmRenameGroup = () => {
  const newLabel = String(renameInput.value || '').trim()
  if (!newLabel) {
    toast.error('组名不能为空')
    return
  }
  const oldLabel = activeGroup.value?.label
  if (newLabel === oldLabel) {
    showRenamePopup.value = false
    return
  }
  if (groups.value.some((g, i) => i !== activeGroupIndex.value && g.label === newLabel)) {
    toast.error(`组名「${newLabel}」已存在`)
    return
  }
  patchActiveGroup({ label: newLabel })
  showRenamePopup.value = false
}

const openSectionPicker = (index: number) => {
  activeGroupIndex.value = index
  sectionPickerValue.value = groups.value[index]?.section || ''
  showSectionPicker.value = true
}

const onSectionConfirm = () => {
  patchActiveGroup({ section: String(sectionPickerValue.value || '').trim() })
}

const loadLaborUsers = async (date?: string) => {
  laborUserList.value = []
  if (!date)
    return
  const res = await http.get<LaborDateUser[] | ApiResult<LaborDateUser[]>>(
    '/labor/date/list',
    { date },
    { skipLoading: true },
  )
  laborUserList.value = unwrapList(res)
}

const clearLaborPersons = () => {
  groups.value = groups.value.map(group => ({
    ...group,
    array: (group.array || []).map((item) => {
      if (item.type === '1')
        return { ...item, userCode: null, nickName: null }
      return item
    }),
  }))
  pool.value = pool.value.filter(item => item.type !== '1')
}

const onWorkDateConfirm = async () => {
  const date = workDateText.value
  form.workDate = date
  await loadLaborUsers(date)
  clearLaborPersons()
}

const addItem = (groupIndex: number) => {
  activeGroupIndex.value = groupIndex
  updateGroupArray(groupIndex, [
    ...(groups.value[groupIndex]?.array || []),
    {
      type: '0',
      userCode: null,
      nickName: null,
    },
  ])
}

const delItem = (groupIndex: number, index: number) => {
  activeGroupIndex.value = groupIndex
  const list = [...(groups.value[groupIndex]?.array || [])]
  list.splice(index, 1)
  updateGroupArray(groupIndex, list)
}

const removePoolPerson = (index: number) => {
  const list = [...pool.value]
  list.splice(index, 1)
  pool.value = list
}

const addPoolItem = () => {
  pool.value = [
    ...pool.value,
    {
      type: '0',
      userCode: null,
      nickName: null,
    },
  ]
}

const peopleAt = (groupIndex: number) => {
  if (groupIndex === POOL_INDEX)
    return pool.value
  return groups.value[groupIndex]?.array || []
}

const replacePeople = (groupIndex: number, list: MesDayLineUserPerson[]) => {
  if (groupIndex === POOL_INDEX) {
    pool.value = list
    return
  }
  updateGroupArray(groupIndex, list)
}

const addPerson = (groupIndex: number, type: string, userCode: string, nickName: string) => {
  const code = String(userCode || '').trim()
  if (!code)
    return false
  const exist = findPersonInAllGroups(code)
  if (exist) {
    toast.show(`${nickName || code}已在${exist.label}`)
    return false
  }
  const person: MesDayLineUserPerson = {
    type,
    userCode: code,
    nickName: nickName || null,
  }
  if (groupIndex === POOL_INDEX) {
    pool.value = [...pool.value, person]
    return true
  }
  updateGroupArray(groupIndex, [
    ...(groups.value[groupIndex]?.array || []),
    person,
  ])
  return true
}

const resolveRecognizedUser = (user: FaceRecognizedUser) => {
  const option = (sysUserList.value || []).find((item) => {
    if (user.userCode && String(item.userCode) === String(user.userCode))
      return true
    return false
  })
  const userCode = String(option?.userCode || user.userCode || '').trim()
  if (!userCode)
    return null
  return {
    userCode,
    nickName: option?.nickName || option?.userName || user.nickName || user.userCode || '',
  }
}

const applyFaceAdd = async (groupIndex: number, users: FaceRecognizedUser[]) => {
  const okNames: string[] = []
  const skipNames: string[] = []
  const intoPool = groupIndex === POOL_INDEX
  const list = intoPool
    ? [...pool.value]
    : [...(groups.value[groupIndex]?.array || [])]
  for (const user of users) {
    const resolved = resolveRecognizedUser(user)
    if (!resolved) {
      skipNames.push(user.nickName || user.userCode || String(user.userId))
      continue
    }
    const label = resolved.nickName || resolved.userCode
    const exist = findPersonInAllGroups(resolved.userCode)
    if (exist || list.some(item => String(item.userCode || '') === resolved.userCode)) {
      skipNames.push(exist ? `${label}已在${exist.label}` : `${label}已在名单中`)
      continue
    }
    list.push({
      type: '0',
      userCode: resolved.userCode,
      nickName: resolved.nickName || null,
    })
    okNames.push(label)
  }
  if (intoPool)
    pool.value = list
  else
    updateGroupArray(groupIndex, list)
  if (!okNames.length) {
    toast.show(skipNames.length ? skipNames.join('；') : '未匹配到可添加人员')
    return
  }
  toast.success(`已添加：${okNames.join('、')}`)
}

const scanFace = (groupIndex: number) => {
  if (scanning.value || btnLoading.value)
    return
  if (groupIndex >= 0)
    activeGroupIndex.value = groupIndex
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['camera'],
    success: async (res) => {
      const path = res.tempFilePaths?.[0]
      if (!path)
        return
      scanning.value = true
      try {
        await loadSysUsers()
        const rec = await recognizeFaces(path, { limit: 0, predictionCount: 1 })
        if (rec?.code !== 200) {
          toast.error(rec?.msg || '识别失败')
          return
        }
        const users = rec.data?.users || []
        if (!users.length) {
          toast.show((rec.data?.faceCount || 0) > 0 ? '未匹配到已录入员工' : '未检测到人脸，请重新拍摄')
          return
        }
        await applyFaceAdd(groupIndex, users)
      }
      catch (e: any) {
        toast.error(e?.message || e?.msg || '识别失败')
      }
      finally {
        scanning.value = false
      }
    },
    fail: (err) => {
      if (String(err?.errMsg || '').includes('cancel'))
        return
      toast.error('打开相机失败，请检查摄像头权限')
    },
  })
}

/** 正式工工牌内容就是工号，按在职人员名单匹配后加入 */
const scanFormalCode = async (groupIndex: number) => {
  if (scanning.value || btnLoading.value)
    return
  if (groupIndex >= 0)
    activeGroupIndex.value = groupIndex
  try {
    const res = await scanCode({
      scanType: ['qrCode', 'barCode'],
    })
    const userCode = String(res?.result || '').trim()
    if (!userCode) {
      toast.error('未识别到工号')
      return
    }
    scanning.value = true
    try {
      await loadSysUsers()
      const option = (sysUserList.value || []).find(item =>
        String(item.userCode || '').trim().toUpperCase() === userCode.toUpperCase(),
      )
      if (!option?.userCode) {
        toast.error(`未找到工号 ${userCode}`)
        return
      }
      const code = String(option.userCode).trim()
      const nickName = option.nickName || option.userName || ''
      if (addPerson(groupIndex, '0', code, nickName))
        toast.success(`已添加：${nickName || code}`)
    }
    finally {
      scanning.value = false
    }
  }
  catch (error: any) {
    if (String(error?.errMsg || '').includes('cancel'))
      return
    toast.error('扫码失败，请重试')
  }
}

const scanLaborBadge = async (groupIndex: number) => {
  if (scanning.value || btnLoading.value)
    return
  if (groupIndex >= 0)
    activeGroupIndex.value = groupIndex
  if (!workDateText.value) {
    toast.error('请先选择日期，再扫码添加劳务')
    return
  }
  try {
    const res = await scanCode({
      scanType: ['qrCode', 'barCode'],
    })
    const scan = String(res?.result || '').trim()
    if (!scan) {
      toast.error('未识别到工牌')
      return
    }
    scanning.value = true
    try {
      const apiRes = await http.get<ApiResult<{ productionCode?: string, userName?: string }>>(
        '/production/mesUserHours/laborByBadge',
        { scan, date: workDateText.value },
      )
      if (apiRes?.code !== 200 || !apiRes.data) {
        toast.error(apiRes?.msg || '未找到劳务工信息')
        return
      }
      const userCode = String(apiRes.data.productionCode || '').trim()
      const nickName = String(apiRes.data.userName || '').trim()
      if (!userCode) {
        toast.error('工牌未绑定生产编号')
        return
      }
      if (!nickName) {
        toast.error('未获取到劳务工姓名')
        return
      }
      if (addPerson(groupIndex, '1', userCode, nickName))
        toast.success(`已添加：${nickName}`)
    }
    finally {
      scanning.value = false
    }
  }
  catch (error: any) {
    if (String(error?.errMsg || '').includes('cancel'))
      return
    toast.error('扫码失败，请重试')
  }
}

const openTypePicker = (groupIndex: number, index: number) => {
  pickerGroupIndex.value = groupIndex
  if (groupIndex >= 0)
    activeGroupIndex.value = groupIndex
  activeIndex.value = index
  typePickerValue.value = peopleAt(groupIndex)[index]?.type || '0'
  showTypePicker.value = true
}

const onTypeConfirm = () => {
  const list = [...peopleAt(pickerGroupIndex.value)]
  const item = list[activeIndex.value]
  if (!item)
    return
  item.type = String(typePickerValue.value || '0')
  item.userCode = null
  item.nickName = null
  replacePeople(pickerGroupIndex.value, list)
}

const openUserPicker = (groupIndex: number, index: number) => {
  pickerGroupIndex.value = groupIndex
  if (groupIndex >= 0)
    activeGroupIndex.value = groupIndex
  const item = peopleAt(groupIndex)[index]
  if (!item?.type) {
    toast.error('请先选择类型')
    return
  }
  if (item.type === '1' && !workDateText.value) {
    toast.error('请先选择日期，再选择劳务人员')
    return
  }
  activeIndex.value = index
  userPickerValue.value = item.userCode || ''
  showUserPicker.value = true
}

const onUserConfirm = (payload: { value: string, selectedItem: SysUserOption }) => {
  const list = [...peopleAt(pickerGroupIndex.value)]
  const item = list[activeIndex.value]
  if (!item)
    return
  const code = String(payload.value || '') || null
  if (code) {
    const exist = findPersonInAllGroups(code)
    if (exist && !(exist.groupIndex === pickerGroupIndex.value && exist.index === activeIndex.value)) {
      toast.error(`${payload.selectedItem?.nickName || code}已在${exist.label}`)
      return
    }
  }
  item.userCode = code
  item.nickName = payload.selectedItem?.nickName || null
  replacePeople(pickerGroupIndex.value, list)
}

/** 触屏长按后拖动；鼠标移动超过阈值后拖动。同一组内不调整顺序 */
const LONG_PRESS_MS = 350
const MOVE_CANCEL_PX = 10
const pageProxy = getCurrentInstance()?.proxy

interface Point {
  x: number
  y: number
}

interface CardBox {
  groupIndex: number
  top: number
  bottom: number
  left: number
  right: number
}

interface RowBox extends CardBox {
  index: number
}

const swallowClick = ref(false)
const dragFrom = ref<{ groupIndex: number, index: number } | null>(null)
const dragOverGroup = ref<number | null>(null)
const dragInsertIndex = ref<number | null>(null)
const dragGhost = ref({ visible: false, name: '', x: 0, y: 0 })

let pressTimer: ReturnType<typeof setTimeout> | null = null
let swallowTimer: ReturnType<typeof setTimeout> | null = null
let measurePromise: Promise<void> | null = null
let finishing = false
let ignoreMouseUntil = 0
let origin: Point = { x: 0, y: 0 }
let point: Point = { x: 0, y: 0 }
let pressed: { groupIndex: number, index: number } | null = null
let cardBoxes: CardBox[] = []
let rowBoxes: RowBox[] = []

function createQuery() {
  return pageProxy
    ? uni.createSelectorQuery().in(pageProxy as any)
    : uni.createSelectorQuery()
}

function readPoint(event: any): Point | null {
  const touch = event?.touches?.[0] || event?.changedTouches?.[0] || event
  const x = Number(touch?.clientX ?? touch?.pageX)
  const y = Number(touch?.clientY ?? touch?.pageY)
  if (!Number.isFinite(x) || !Number.isFinite(y))
    return null
  return { x, y }
}

function movedPast(from: Point, to: Point) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  return dx * dx + dy * dy > MOVE_CANCEL_PX * MOVE_CANCEL_PX
}

function contains(rect: CardBox, x: number, y: number) {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
}

function cardIndexOf(id?: string) {
  if (id === 'pool-card')
    return POOL_INDEX
  const matched = String(id || '').match(/^group-card-(\d+)$/)
  return matched ? Number(matched[1]) : Number.NaN
}

function rowIndexOf(id?: string) {
  const poolMatched = String(id || '').match(/^person-row-pool-(\d+)$/)
  if (poolMatched)
    return { groupIndex: POOL_INDEX, index: Number(poolMatched[1]) }
  const matched = String(id || '').match(/^person-row-(\d+)-(\d+)$/)
  if (!matched)
    return null
  return { groupIndex: Number(matched[1]), index: Number(matched[2]) }
}

function toBox(rect: any, groupIndex: number): CardBox {
  return {
    groupIndex,
    top: Number(rect?.top) || 0,
    bottom: Number(rect?.bottom) || 0,
    left: Number(rect?.left) || 0,
    right: Number(rect?.right) || 0,
  }
}

function clearPress() {
  if (!pressTimer)
    return
  clearTimeout(pressTimer)
  pressTimer = null
}

function detachMouse() {
  if (typeof window === 'undefined')
    return
  window.removeEventListener('mousemove', onWindowMouseMove)
  window.removeEventListener('mouseup', onWindowMouseUp)
}

function measureDropTargets() {
  return new Promise<void>((resolve) => {
    const query = createQuery()
    query.selectAll('.group-card').boundingClientRect()
    query.selectAll('.person-row').boundingClientRect()
    query.exec((res) => {
      const cards = Array.isArray(res?.[0]) ? res[0] : []
      const rows = Array.isArray(res?.[1]) ? res[1] : []
      cardBoxes = cards.flatMap((rect: any) => {
        const groupIndex = cardIndexOf(rect?.id)
        return Number.isInteger(groupIndex) ? [toBox(rect, groupIndex)] : []
      })
      rowBoxes = rows.flatMap((rect: any) => {
        const parsed = rowIndexOf(rect?.id)
        return parsed ? [{ ...toBox(rect, parsed.groupIndex), index: parsed.index }] : []
      })
      resolve()
    })
  })
}

function listLength(groupIndex: number) {
  if (groupIndex === POOL_INDEX)
    return pool.value.length
  return groups.value[groupIndex]?.array?.length || 0
}

function personAt(groupIndex: number, index: number) {
  if (groupIndex === POOL_INDEX)
    return pool.value[index]
  return groups.value[groupIndex]?.array?.[index]
}

function updateDrag(x: number, y: number) {
  point = { x, y }
  dragGhost.value = { ...dragGhost.value, visible: true, x, y }
  const card = cardBoxes.find(rect => contains(rect, x, y))
  if (!card || card.groupIndex === dragFrom.value?.groupIndex) {
    dragOverGroup.value = null
    dragInsertIndex.value = null
    return
  }
  dragOverGroup.value = card.groupIndex
  const rows = rowBoxes
    .filter(rect => rect.groupIndex === card.groupIndex)
    .sort((a, b) => a.index - b.index)
  if (!rows.length) {
    dragInsertIndex.value = listLength(card.groupIndex)
    return
  }
  const hit = rows.find(row => y < (row.top + row.bottom) / 2)
  dragInsertIndex.value = hit ? hit.index : rows.length
}

function beginDrag(x: number, y: number) {
  if (!pressed)
    return
  const { groupIndex, index } = pressed
  const person = personAt(groupIndex, index)
  if (!person)
    return
  clearPress()
  dragFrom.value = { groupIndex, index }
  point = { x, y }
  dragGhost.value = {
    visible: true,
    name: person.nickName || person.userCode || '未填写',
    x,
    y,
  }
  uni.vibrateShort({})
  measurePromise = measureDropTargets()
  measurePromise.then(() => {
    if (dragFrom.value)
      updateDrag(point.x, point.y)
  })
}

function resetDrag() {
  pressed = null
  dragFrom.value = null
  dragOverGroup.value = null
  dragInsertIndex.value = null
  dragGhost.value = { visible: false, name: '', x: 0, y: 0 }
  cardBoxes = []
  rowBoxes = []
  measurePromise = null
  swallowClick.value = true
  if (swallowTimer)
    clearTimeout(swallowTimer)
  swallowTimer = setTimeout(() => {
    swallowClick.value = false
    swallowTimer = null
  }, 300)
}

function movePerson(fromGroup: number, fromIndex: number, toGroup: number, toIndex?: number) {
  if (fromGroup === toGroup)
    return
  const nextGroups = groups.value.map(group => ({ ...group, array: [...(group.array || [])] }))
  const nextPool = [...pool.value]
  const source = fromGroup === POOL_INDEX ? nextPool : nextGroups[fromGroup]?.array
  const target = toGroup === POOL_INDEX ? nextPool : nextGroups[toGroup]?.array
  if (!source || !target || fromIndex < 0 || fromIndex >= source.length)
    return
  const [person] = source.splice(fromIndex, 1)
  if (!person)
    return
  const at = Math.max(0, Math.min(toIndex ?? target.length, target.length))
  target.splice(at, 0, person)
  groups.value = nextGroups
  pool.value = nextPool
  if (toGroup >= 0)
    activeGroupIndex.value = toGroup
}

async function finishDrag(next?: Point | null) {
  clearPress()
  ignoreMouseUntil = Date.now() + 800
  detachMouse()
  const from = dragFrom.value
  if (!from || finishing) {
    pressed = null
    return
  }
  finishing = true
  if (next)
    point = next
  try {
    if (measurePromise)
      await measurePromise
    updateDrag(point.x, point.y)
    const toGroup = dragOverGroup.value
    const toIndex = dragInsertIndex.value
    resetDrag()
    if (toGroup != null && toGroup !== from.groupIndex)
      movePerson(from.groupIndex, from.index, toGroup, toIndex ?? undefined)
  }
  finally {
    finishing = false
  }
}

function canStartDrag() {
  return !dragFrom.value && !btnLoading.value && !scanning.value
}

function onHandleTouchStart(event: any, groupIndex: number, index: number) {
  if (!canStartDrag())
    return
  const next = readPoint(event)
  if (!next)
    return
  ignoreMouseUntil = Date.now() + 800
  origin = point = next
  pressed = { groupIndex, index }
  clearPress()
  pressTimer = setTimeout(() => {
    pressTimer = null
    beginDrag(point.x, point.y)
  }, LONG_PRESS_MS)
}

function onHandleTouchMove(event: any) {
  const next = readPoint(event)
  if (!next)
    return
  point = next
  if (!dragFrom.value) {
    if (movedPast(origin, point))
      clearPress()
    return
  }
  updateDrag(point.x, point.y)
}

function onHandleTouchEnd(event: any) {
  finishDrag(readPoint(event))
}

function onHandleTouchCancel() {
  ignoreMouseUntil = Date.now() + 800
  clearPress()
  detachMouse()
  if (!dragFrom.value || finishing) {
    pressed = null
    return
  }
  resetDrag()
}

function onWindowMouseMove(event: any) {
  event.preventDefault?.()
  const next = readPoint(event)
  if (!next)
    return
  point = next
  if (!dragFrom.value) {
    if (pressed && movedPast(origin, point))
      beginDrag(point.x, point.y)
    return
  }
  updateDrag(point.x, point.y)
}

function onWindowMouseUp(event: any) {
  finishDrag(readPoint(event))
}

function onHandleMouseDown(event: any, groupIndex: number, index: number) {
  if (Date.now() < ignoreMouseUntil || !canStartDrag())
    return
  if (event.button != null && event.button !== 0)
    return
  const next = readPoint(event)
  if (!next)
    return
  event.preventDefault?.()
  origin = point = next
  pressed = { groupIndex, index }
  if (typeof window === 'undefined')
    return
  window.addEventListener('mousemove', onWindowMouseMove)
  window.addEventListener('mouseup', onWindowMouseUp)
}

const focusGroup = (groupIndex: number) => {
  activeGroupIndex.value = groupIndex
  const query = createQuery()
  query.select(`#group-card-${groupIndex}`).boundingClientRect()
  query.selectViewport().scrollOffset()
  query.exec((res) => {
    const rect = res?.[0] as any
    const viewport = res?.[1] as any
    if (!rect || !viewport)
      return
    const scrollTop = Number(viewport.scrollTop) || 0
    uni.pageScrollTo({
      scrollTop: Math.max(0, scrollTop + Number(rect.top) - 12),
      duration: 200,
    })
  })
}

const resetForm = () => {
  const defaults = inferWorkShiftFromNow()
  Object.assign(form, {
    id: undefined,
    userCode: authStore.user?.userCode || '',
    userJson: '',
    workDate: defaults.workDate,
    sailings: defaults.sailings,
    remark: '',
  })
  groups.value = [createEmptyDayLineUserGroup()]
  pool.value = []
  activeGroupIndex.value = 0
  laborUserList.value = []
}

const init = async (id: number) => {
  if (!id)
    return
  loading.loading('加载中...')
  try {
    await loadSysUsers()
    const res = await getDayLineUser(id)
    if (res.code === 200 && res.data) {
      Object.assign(form, {
        id: res.data.id,
        userCode: res.data.userCode || '',
        userJson: res.data.userJson || '',
        workDate: formatDateParam(res.data.workDate),
        sailings: res.data.sailings != null ? String(res.data.sailings) : '',
        remark: res.data.remark || '',
      })
      if (workDateText.value)
        await loadLaborUsers(workDateText.value)
      groups.value = parseMesDayLineUserJson(res.data.userJson)
      activeGroupIndex.value = 0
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
  const workDate = workDateText.value
  if (!workDate) {
    toast.error('请选择日期')
    return
  }
  if (!form.userCode?.trim()) {
    toast.error('请选择线长')
    return
  }
  if (form.sailings == null || form.sailings === '') {
    toast.error('请选择班次')
    return
  }
  for (let gi = 0; gi < groups.value.length; gi++) {
    const group = groups.value[gi]
    if (!String(group.section || '').trim()) {
      toast.error(`请为「${group.label}」选择工段`)
      focusGroup(gi)
      return
    }
    const list = group.array || []
    for (let i = 0; i < list.length; i++) {
      const item = list[i]
      if (!item.type) {
        toast.error(`${group.label}第${i + 1}行请选择类型`)
        focusGroup(gi)
        return
      }
      if (!item.userCode) {
        toast.error(`${group.label}第${i + 1}行请选择工号`)
        focusGroup(gi)
        return
      }
    }
  }

  const pendingCount = pool.value.filter(item => String(item.userCode || '').trim()).length
  if (pendingCount > 0) {
    const modalRes = await uni.showModal({
      title: '待分组未保存',
      content: `待分组还有 ${pendingCount} 人，提交时不会写入名单。请先拖入分组，或确认继续提交。`,
      confirmText: '继续提交',
      cancelText: '返回调整',
    })
    if (!modalRes.confirm)
      return
  }

  btnLoading.value = true
  try {
    const payload: MesDayLineUser = {
      ...form,
      workDate,
      userJson: stringifyMesDayLineUserJson(groups.value),
    }
    const res = form.id
      ? await updateDayLineUser(payload)
      : await addDayLineUser(payload)

    if (res.code === 200) {
      toast.success({
        msg: form.id ? '修改成功' : '新增成功',
        closed() {
          uni.navigateBack().then(() => {
            uni.$emit('refreshDayLineUser')
          })
        },
      })
    }
    else {
      toast.error(res.msg || '提交失败')
    }
  }
  finally {
    btnLoading.value = false
  }
}

let eventChannel: UniApp.EventChannel | null = null

onLoad(async (options) => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)

  resetForm()
  await loadSysUsers()

  const id = resolvePageQueryId(options as Record<string, unknown>)
  if (id) {
    await init(id)
    return
  }
  if (form.workDate)
    await loadLaborUsers(form.workDate)
})

onUnload(() => {
  clearPress()
  detachMouse()
  if (swallowTimer) {
    clearTimeout(swallowTimer)
    swallowTimer = null
  }
  eventChannel?.off('init', init)
  eventChannel = null
})
</script>

<template>
  <wd-select-picker
    v-model="typePickerValue"
    v-model:visible="showTypePicker"
    type="radio"
    :columns="typeOptions"
    @confirm="onTypeConfirm"
  />
  <SearchSelect
    v-model="userPickerValue"
    v-model:visible="showUserPicker"
    title="选择工号"
    placeholder="搜索工号或姓名"
    :options="personPickerOptions"
    :search-keys="['label', 'value', 'nickName']"
    search-hint="人员较多，请输入工号或姓名搜索"
    @confirm="onUserConfirm"
  />
  <SearchSelect
    v-model="form.userCode"
    v-model:visible="showLeaderPicker"
    title="选择线长"
    placeholder="搜索工号或姓名"
    :options="sysUserOptions"
    :search-keys="['label', 'value', 'nickName']"
    search-hint="人员较多，请输入工号或姓名搜索"
  />
  <wd-select-picker
    v-model="form.sailings"
    v-model:visible="showSailingsPicker"
    type="radio"
    :columns="sailingsOptions"
  />
  <wd-select-picker
    v-model="sectionPickerValue"
    v-model:visible="showSectionPicker"
    type="radio"
    title="选择工段"
    :columns="sectionOptions"
    @confirm="onSectionConfirm"
  />
  <wd-datetime-picker
    v-model="workDatePickerValue"
    v-model:visible="showWorkDatePicker"
    type="date"
    @confirm="onWorkDateConfirm"
  />
  <wd-popup v-model="showRenamePopup" position="center" closable custom-style="border-radius: 16rpx; width: 80%;">
    <view class="rename-popup">
      <view class="rename-popup__title">
        修改组名
      </view>
      <wd-input
        v-model="renameInput"
        clearable
        placeholder="请输入组名，如 1组"
      />
      <view class="rename-popup__actions">
        <wd-button plain @click="showRenamePopup = false">
          取消
        </wd-button>
        <wd-button type="primary" @click="confirmRenameGroup">
          确定
        </wd-button>
      </view>
    </view>
  </wd-popup>

  <view class="page-wrap">
    <view v-if="swallowClick" class="drag-mask" @click.stop />
    <view
      class="drag-ghost"
      :class="{ 'is-visible': dragGhost.visible }"
      :style="{ left: `${dragGhost.x}px`, top: `${dragGhost.y}px` }"
    >
      {{ dragGhost.name }}
    </view>
    <!-- 基础信息 -->
    <wd-form :model="form" :title-width="110">
      <wd-form-item
        title="日期"
        prop="workDate"
        required
        is-link
        :value="workDateText || '请选择日期'"
        @click="showWorkDatePicker = true"
      />
      <wd-form-item
        title="线长"
        prop="userCode"
        required
        is-link
        :value="leaderLabel || '请选择线长'"
        @click="showLeaderPicker = true"
      />
      <wd-form-item
        title="班次"
        prop="sailings"
        required
        is-link
        :value="form.sailings === '' || form.sailings == null ? '请选择班次' : sailingsLabel"
        @click="showSailingsPicker = true"
      />
    </wd-form>

    <!-- 分组人员 -->
    <view class="person-section">
      <view class="section-title-row">
        <view class="section-title">
          人员名单
        </view>
        <view class="section-actions">
          <wd-button size="small" plain :loading="copyingLast" @click="importLastRoster">
            带入上次名单
          </wd-button>
          <wd-button size="small" plain @click="addGroup">
            新增组
          </wd-button>
        </view>
      </view>
      <view class="group-hint">
        可先在待分组扫脸、扫码或手动添加，按住左侧手柄拖进分组；待分组不会保存
      </view>

      <view
        id="pool-card"
        class="group-card pool-card"
        :class="{ 'is-drop-target': dragOverGroup === POOL_INDEX }"
      >
        <view class="group-card__head">
          <view class="group-card__title">
            <text>待分组</text>
            <text class="group-card__count">
              {{ pool.length }}人
            </text>
            <text class="pool-card__note">
              临时存放，不会提交
            </text>
          </view>
        </view>

        <view v-if="dragOverGroup === POOL_INDEX" class="drop-hint">
          松手放入待分组
        </view>

        <view class="face-actions">
          <view class="face-action" :class="{ 'is-busy': scanning || btnLoading }" @click="scanFace(POOL_INDEX)">
            <text class="ali-icon ali-renlianshibie face-action__icon" />
            <view class="face-action__texts">
              <text class="face-action__label">
                扫脸添加
              </text>
              <text class="face-action__sub">
                正式及长期劳务
              </text>
            </view>
          </view>
          <view class="face-action face-action--formal" :class="{ 'is-busy': scanning || btnLoading }" @click="scanFormalCode(POOL_INDEX)">
            <text class="ali-icon ali-renyuanmingdan face-action__icon" />
            <view class="face-action__texts">
              <text class="face-action__label">
                扫码添加
              </text>
              <text class="face-action__sub">
                正式工
              </text>
            </view>
          </view>
          <view class="face-action face-action--labor" :class="{ 'is-busy': scanning || btnLoading }" @click="scanLaborBadge(POOL_INDEX)">
            <text class="ali-icon ali-renlianshibie1 face-action__icon" />
            <view class="face-action__texts">
              <text class="face-action__label">
                扫码添加
              </text>
              <text class="face-action__sub">
                劳务公司
              </text>
            </view>
          </view>
        </view>

        <view
          class="person-list"
          :class="{
            'is-insert-end': dragOverGroup === POOL_INDEX && dragInsertIndex === pool.length && pool.length > 0,
          }"
        >
          <view class="person-head">
            <view class="col-handle" />
            <text class="col-type">
              类型
            </text>
            <text class="col-code">
              工号
            </text>
            <text class="col-name">
              姓名
            </text>
            <view class="col-del" @click="addPoolItem">
              <view class="icon-btn icon-btn-add">
                <wd-icon name="plus" color="#1d4ed8" size="18px" />
              </view>
            </view>
          </view>
          <view v-if="!pool.length" class="person-empty">
            先扫脸、扫码或点右侧添加，再拖到下方分组
          </view>
          <view
            v-for="(item, index) in pool"
            :id="`person-row-pool-${index}`"
            :key="`pool-person-${item.userCode || index}`"
            class="person-row"
            :class="{
              'is-dragging': dragFrom && dragFrom.groupIndex === POOL_INDEX && dragFrom.index === index,
              'is-insert-before': dragOverGroup === POOL_INDEX && dragInsertIndex === index,
            }"
          >
            <view
              class="col-handle drag-handle"
              @touchstart.stop="onHandleTouchStart($event, POOL_INDEX, index)"
              @touchmove.stop.prevent="onHandleTouchMove"
              @touchend.stop="onHandleTouchEnd"
              @touchcancel.stop="onHandleTouchCancel"
              @mousedown.stop.prevent="onHandleMouseDown($event, POOL_INDEX, index)"
            >
              <view class="drag-handle__bar" />
              <view class="drag-handle__bar" />
              <view class="drag-handle__bar" />
            </view>
            <view class="col-type" @click="openTypePicker(POOL_INDEX, index)">
              <text :class="item.type ? 'cell-value-link' : 'cell-placeholder'">
                {{ typeLabel(item.type) }}
              </text>
            </view>
            <view class="col-code" @click="openUserPicker(POOL_INDEX, index)">
              <text :class="item.userCode ? 'cell-value-link' : 'cell-placeholder'">
                {{ item.userCode || '请选择' }}
              </text>
            </view>
            <text class="col-name">
              {{ item.nickName || '-' }}
            </text>
            <view class="col-del" @click="removePoolPerson(index)">
              <view class="icon-btn icon-btn-del">
                <wd-icon name="delete" color="#cf1322" size="18px" />
              </view>
            </view>
          </view>
        </view>
      </view>

      <view class="group-grid">
        <view
          v-for="(group, gi) in groups"
          :key="`${group.label}-${gi}`"
          class="group-cell"
        >
          <view
            :id="`group-card-${gi}`"
            class="group-card"
            :class="{
              'is-active': activeGroupIndex === gi,
              'is-drop-target': dragOverGroup === gi,
            }"
          >
            <view class="group-card__head">
              <view class="group-card__title">
                <text>{{ group.label }}</text>
                <text v-if="sectionLabel(group.section)" class="group-card__badge">
                  {{ sectionLabel(group.section) }}
                </text>
                <text class="group-card__count">
                  {{ (group.array || []).length }}人
                </text>
              </view>
              <view class="group-card__ops">
                <text class="group-op" @click="openRenameGroup(gi)">
                  改名
                </text>
                <text
                  v-if="groups.length > 1"
                  class="group-op group-op--danger"
                  @click="removeGroup(gi)"
                >
                  删除
                </text>
              </view>
            </view>

            <view v-if="dragOverGroup === gi" class="drop-hint">
              松手放入此组
            </view>

            <view class="section-row" @click="openSectionPicker(gi)">
              <text class="section-row__label">
                <text class="section-row__required">
                  *
                </text>工段
              </text>
              <text :class="group.section ? 'section-row__value' : 'section-row__placeholder'">
                {{ sectionLabel(group.section) || '请选择工段' }}
              </text>
              <wd-icon name="arrow-right" size="16px" color="#c0c4cc" />
            </view>

            <view class="face-actions">
              <view class="face-action" :class="{ 'is-busy': scanning || btnLoading }" @click="scanFace(gi)">
                <text class="ali-icon ali-renlianshibie face-action__icon" />
                <view class="face-action__texts">
                  <text class="face-action__label">
                    扫脸添加
                  </text>
                  <text class="face-action__sub">
                    正式及长期劳务 · {{ group.label }}
                  </text>
                </view>
              </view>
              <view class="face-action face-action--formal" :class="{ 'is-busy': scanning || btnLoading }" @click="scanFormalCode(gi)">
                <text class="ali-icon ali-renyuanmingdan face-action__icon" />
                <view class="face-action__texts">
                  <text class="face-action__label">
                    扫码添加
                  </text>
                  <text class="face-action__sub">
                    正式工 · {{ group.label }}
                  </text>
                </view>
              </view>
              <view class="face-action face-action--labor" :class="{ 'is-busy': scanning || btnLoading }" @click="scanLaborBadge(gi)">
                <text class="ali-icon ali-renlianshibie1 face-action__icon" />
                <view class="face-action__texts">
                  <text class="face-action__label">
                    扫码添加
                  </text>
                  <text class="face-action__sub">
                    劳务公司 · {{ group.label }}
                  </text>
                </view>
              </view>
            </view>

            <view
              class="person-list"
              :class="{
                'is-insert-end': dragOverGroup === gi && dragInsertIndex === (group.array || []).length && (group.array || []).length > 0,
              }"
            >
              <view class="person-head">
                <view class="col-handle" />
                <text class="col-type">
                  类型
                </text>
                <text class="col-code">
                  工号
                </text>
                <text class="col-name">
                  姓名
                </text>
                <view class="col-del" @click="addItem(gi)">
                  <view class="icon-btn icon-btn-add">
                    <wd-icon name="plus" color="#1d4ed8" size="18px" />
                  </view>
                </view>
              </view>
              <view v-if="!(group.array || []).length" class="person-empty">
                暂无人员，请扫脸/扫码或点击添加
              </view>
              <view
                v-for="(item, index) in group.array"
                :id="`person-row-${gi}-${index}`"
                :key="`person-${gi}-${index}`"
                class="person-row"
                :class="{
                  'is-dragging': dragFrom && dragFrom.groupIndex === gi && dragFrom.index === index,
                  'is-insert-before': dragOverGroup === gi && dragInsertIndex === index,
                }"
              >
                <view
                  class="col-handle drag-handle"
                  @touchstart.stop="onHandleTouchStart($event, gi, index)"
                  @touchmove.stop.prevent="onHandleTouchMove"
                  @touchend.stop="onHandleTouchEnd"
                  @touchcancel.stop="onHandleTouchCancel"
                  @mousedown.stop.prevent="onHandleMouseDown($event, gi, index)"
                >
                  <view class="drag-handle__bar" />
                  <view class="drag-handle__bar" />
                  <view class="drag-handle__bar" />
                </view>
                <view class="col-type" @click="openTypePicker(gi, index)">
                  <text :class="item.type ? 'cell-value-link' : 'cell-placeholder'">
                    {{ typeLabel(item.type) }}
                  </text>
                </view>
                <view class="col-code" @click="openUserPicker(gi, index)">
                  <text :class="item.userCode ? 'cell-value-link' : 'cell-placeholder'">
                    {{ item.userCode || '请选择' }}
                  </text>
                </view>
                <text class="col-name">
                  {{ item.nickName || '-' }}
                </text>
                <view class="col-del" @click="delItem(gi, index)">
                  <view class="icon-btn icon-btn-del">
                    <wd-icon name="delete" color="#cf1322" size="18px" />
                  </view>
                </view>
              </view>
            </view>
          </view>
        </view>
      </view>
    </view>

    <wd-form :model="form" :title-width="110">
      <wd-form-item title="备注" prop="remark">
        <wd-textarea v-model="form.remark" placeholder="请输入备注" />
      </wd-form-item>
    </wd-form>
  </view>

  <view class="bottom-btn">
    <wd-button block :loading="btnLoading" @click="submit">
      提交
    </wd-button>
  </view>
</template>

<style lang="scss" scoped>
.page-wrap {
  padding: 12rpx 0 180rpx;
}

.cell-value-link {
  color: #1d4ed8;
  font-size: 26rpx;
}

.cell-placeholder {
  color: #909399;
  font-size: 26rpx;
}

.face-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
  margin: 12rpx 0 16rpx;
}

.face-action {
  flex: 1 1 30%;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  min-height: 96rpx;
  padding: 10rpx 8rpx;
  border-radius: 12rpx;
  background: #ecf5ff;
  color: #1d4ed8;
}

.face-action--formal {
  background: #f6ffed;
  color: #389e0d;
}

.face-action--labor {
  background: #fff7e6;
  color: #d46b08;
}

.face-action.is-busy {
  opacity: 0.6;
}

.face-action__icon {
  font-size: 40rpx;
}

.face-action__texts {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  gap: 4rpx;
  min-width: 0;
}

.face-action__label {
  font-size: 26rpx;
  font-weight: 600;
}

.face-action__sub {
  font-size: 20rpx;
  font-weight: 400;
  line-height: 1.3;
  opacity: 0.85;
}

.person-section {
  margin: 8rpx 24rpx 20rpx;
}

.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin-bottom: 12rpx;
}

.section-title {
  padding-left: 12rpx;
  border-left: 8rpx solid var(--wot-theme-color, #007aff);
  font-size: 28rpx;
  font-weight: 600;
  color: var(--wot-text-primary, #333);
}

.section-actions {
  display: flex;
  align-items: center;
  gap: 8rpx;
}

.group-hint {
  margin: -4rpx 0 16rpx;
  color: #909399;
  font-size: 22rpx;
}

.group-grid {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
}

.group-cell {
  width: 50%;
  box-sizing: border-box;
  padding: 0 8rpx 16rpx 0;
}

.group-cell:nth-child(2n) {
  padding: 0 0 16rpx 8rpx;
}

.group-card {
  height: 100%;
  box-sizing: border-box;
  padding: 16rpx;
  border: 2rpx solid #e4e7ed;
  border-radius: 12rpx;
  background: #ffffff;
}

.group-card.is-active {
  border-color: #1d4ed8;
}

.group-card.is-drop-target {
  border-color: #1d4ed8;
  background: #f5f9ff;
}

.pool-card {
  margin-bottom: 16rpx;
  border-style: dashed;
  background: #fafafa;
}

.pool-card.is-drop-target {
  border-style: solid;
  border-color: #1d4ed8;
  background: #f5f9ff;
}

.pool-card__note {
  color: #909399;
  font-size: 22rpx;
  font-weight: 400;
}

.group-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8rpx;
  margin-bottom: 8rpx;
}

.group-card__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8rpx;
  min-width: 0;
  font-size: 28rpx;
  font-weight: 600;
  color: #303133;
}

.group-card__badge {
  padding: 0 10rpx;
  border-radius: 8rpx;
  background: #ecf5ff;
  color: #1d4ed8;
  font-size: 22rpx;
  font-weight: 500;
  line-height: 36rpx;
}

.group-card__count {
  color: #606266;
  font-size: 22rpx;
  font-weight: 400;
}

.group-card__ops {
  display: flex;
  flex: none;
  align-items: center;
}

.group-op {
  padding: 4rpx 10rpx;
  color: #1d4ed8;
  font-size: 24rpx;
}

.group-op--danger {
  color: #cf1322;
}

.drop-hint {
  margin-bottom: 8rpx;
  color: #1d4ed8;
  font-size: 22rpx;
}

.section-row {
  display: flex;
  align-items: center;
  min-height: 72rpx;
  margin-bottom: 8rpx;
  padding: 0 8rpx;
  border-radius: 8rpx;
  background: #f5f7fa;
}

.section-row__label {
  flex: none;
  margin-right: 12rpx;
  color: #606266;
  font-size: 26rpx;
}

.section-row__required {
  margin-right: 4rpx;
  color: #cf1322;
}

.section-row__value,
.section-row__placeholder {
  flex: 1;
  min-width: 0;
  font-size: 26rpx;
}

.section-row__value {
  color: #303133;
}

.section-row__placeholder {
  color: #909399;
}

.rename-popup {
  padding: 32rpx 28rpx 28rpx;
}

.rename-popup__title {
  margin-bottom: 24rpx;
  font-size: 30rpx;
  font-weight: 600;
  color: #303133;
  text-align: center;
}

.rename-popup__actions {
  display: flex;
  justify-content: flex-end;
  gap: 16rpx;
  margin-top: 28rpx;
}

.person-list {
  overflow: hidden;
  border-radius: 8rpx;
  background: #ffffff;
}

.person-list.is-insert-end {
  box-shadow: inset 0 -4rpx 0 #1d4ed8;
}

.person-head,
.person-row {
  display: flex;
  align-items: center;
  border-bottom: 1px solid #ebeef5;
}

.person-head {
  background: #f5f7fa;
  color: #606266;
  font-size: 22rpx;
  font-weight: 600;
}

.person-row {
  min-height: 80rpx;
  color: #303133;
  font-size: 24rpx;
  background: #ffffff;
}

.person-row.is-dragging {
  opacity: 0.35;
}

.person-row.is-insert-before {
  box-shadow: inset 0 4rpx 0 #1d4ed8;
}

.person-empty {
  padding: 32rpx 12rpx;
  text-align: center;
  color: #606266;
  font-size: 24rpx;
}

.col-handle {
  width: 48rpx;
  flex: none;
}

.col-type {
  width: 72rpx;
  flex: none;
  text-align: center;
}

.col-code {
  flex: 1.2;
  min-width: 0;
  padding: 0 4rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.col-name {
  flex: 0.9;
  min-width: 0;
  padding: 0 4rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.col-del {
  width: 56rpx;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
}

.drag-handle {
  align-self: stretch;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  touch-action: none;
  cursor: grab;
}

.drag-handle__bar {
  width: 22rpx;
  height: 4rpx;
  border-radius: 2rpx;
  background: #909399;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44rpx;
  height: 44rpx;
  border-radius: 8rpx;
}

.icon-btn-add {
  background: #ecf5ff;
}

.icon-btn-del {
  background: #fff1f0;
}

.drag-mask {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 998;
  background: transparent;
}

.drag-ghost {
  position: fixed;
  z-index: 1001;
  max-width: 360rpx;
  padding: 12rpx 20rpx;
  border-radius: 12rpx;
  background: #1d4ed8;
  color: #ffffff;
  font-size: 26rpx;
  line-height: 1.4;
  opacity: 0;
  transform: translate(-50%, -120%);
  pointer-events: none;
  box-shadow: 0 8rpx 24rpx rgba(29, 78, 216, 0.28);
}

.drag-ghost.is-visible {
  opacity: 1;
}

.bottom-btn {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16rpx 24rpx 32rpx;
  background: #ffffff;
  z-index: 10;
}
</style>
