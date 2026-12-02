<script setup lang="ts">
import type { ApiResult } from '@/types/common/apiResult'
import type { LotRule } from '@/types/production/lotRule'
import type { LotRuleItem } from '@/types/production/lotRuleItem'
import { useGlobalLoading } from '@/composables/useGlobalLoading'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { lotRuleLabels as labels } from '@/constants/production/lotRuleLabels'
import {
  buildLotRulePreviewSegments,
  getLotRuleItemDetailText,
  getLotRuleItemTypeLabel,
  getLotRuleMb005Label,
} from '@/utils/production/lotRulePreview'
import { buildLotRuleDescription, buildLotRulePreviewText, parseLotRuleImgs, parseLotRuleItems } from '@/utils/production/lotRuleValidate'
import http from '@/utils/request'

definePage({
  name: 'lotRuleDetail',
  style: {
    navigationBarTitleText: labels.pageTitle,
  },
})

interface LotRuleInitParams {
  id?: number
  customerId?: number
  mb005?: string
  itemCode?: string
}

const toast = useGlobalToast()
const loading = useGlobalLoading()
const lotRule = reactive<{ data: LotRule | null }>({ data: null })
const itemArray = reactive<LotRuleItem[]>([])

const ruleDescription = computed(() => {
  if (lotRule.data?.description)
    return lotRule.data.description
  if (itemArray.length)
    return buildLotRuleDescription(itemArray)
  return '-'
})

const previewSegments = computed(() => buildLotRulePreviewSegments(itemArray))
const previewText = computed(() => {
  if (!itemArray.length)
    return ''
  return buildLotRulePreviewText(itemArray)
})
const imgList = computed(() => parseLotRuleImgs(lotRule.data?.imgs))

const previewImgs = (index: number) => {
  if (!imgList.value.length)
    return
  uni.previewImage({
    current: index,
    urls: imgList.value,
  })
}

const itemTableData = computed(() => itemArray.map((item, index) => ({
  label: item.label || `${labels.itemPrefix}${index + 1}`,
  type: getLotRuleItemTypeLabel(item.type),
  config: getLotRuleItemDetailText(item),
  remark: item.remark || '-',
})))

const applyLotRule = (data: LotRule | null) => {
  lotRule.data = data
  itemArray.length = 0
  if (data?.itemArray)
    itemArray.push(...parseLotRuleItems(data.itemArray))
}

const loadById = async (id: number) => {
  const res: ApiResult<LotRule> = await http.get(`/production/lotRule/${id}`, undefined, { skipLoading: true })
  if (res.code === 200 && res.data)
    applyLotRule(res.data)
  else
    applyLotRule(null)
}

const loadByParams = async (customerId?: number, mb005?: string, itemCode?: string) => {
  // 必须按客户匹配；无客户或未维护规则时不展示规则
  if (!customerId || !mb005) {
    applyLotRule(null)
    return
  }
  const params: Record<string, string | number> = { customerId, mb005 }
  const code = String(itemCode || '').trim()
  if (code)
    params.itemCode = code

  const res: ApiResult<LotRule | null> = await http.get(
    '/production/lotRule/getByParams',
    params,
    { skipLoading: true },
  )
  if (res.code === 200 && res.data)
    applyLotRule(res.data)
  else
    applyLotRule(null)
}

const init = async (params: LotRuleInitParams) => {
  loading.loading(labels.loading)
  try {
    if (params.id) {
      await loadById(Number(params.id))
      return
    }
    if (params.mb005) {
      await loadByParams(params.customerId, params.mb005, params.itemCode)
      return
    }
    applyLotRule(null)
  }
  catch {
    applyLotRule(null)
    toast.error(labels.loadFailed)
  }
  finally {
    loading.close()
  }
}

let eventChannel: UniApp.EventChannel | null = null

onLoad((query) => {
  const instance = getCurrentInstance() as any
  const pageVm = instance?.proxy as any
  eventChannel = pageVm?.getOpenerEventChannel?.() ?? null
  eventChannel?.on('init', init)

  const id = query?.id ? Number(query.id) : undefined
  const customerId = query?.customerId ? Number(query.customerId) : undefined
  const mb005 = query?.mb005 ? String(query.mb005) : undefined
  const itemCode = query?.itemCode ? decodeURIComponent(String(query.itemCode)) : undefined
  if (id || mb005)
    init({ id, customerId, mb005, itemCode })
})

onUnload(() => {
  eventChannel?.off('init', init)
  eventChannel = null
})
</script>

<template>
  <view class="lot-rule-detail">
    <wd-empty v-if="!lotRule.data" :description="labels.empty" />

    <template v-else>
      <view class="section-card match-guide">
        <view class="section-card__title">
          匹配规则(优先级从上往下递减，必须按客户匹配；该客户未维护规则则不校验):
        </view>
        <view class="match-guide__line">
          <view>1.客户+品号专属规则</view>
          <view>2.客户+品类专属规则</view>
          <view>3.客户+通用规则</view>
        </view>
        <view class="section-card__title">
          填写注意事项:
        </view>
        <view class="match-guide__line">
          <view>1.填写时要严格匹配空格与换行(批号开始结束位置不能用空格与换行，不可以连续换行，或者连续空格)</view>
          <view>2.由于e10系统限制，请在录入e10系统时(人为遵守上面规则，由于e10系统无法录入换行，这里保存的时候会另外存一份e10物料批号自动转换行为空格，方便与e10系统匹配)</view>
        </view>
      </view>

      <wd-form :model="lotRule.data" :title-width="110">
        <wd-form-item :title="labels.customerName">
          {{ lotRule.data.customerName || '-' }}
        </wd-form-item>
        <wd-form-item :title="labels.name">
          {{ lotRule.data.name || '-' }}
        </wd-form-item>
        <wd-form-item :title="labels.rule">
          {{ ruleDescription }}
        </wd-form-item>
        <wd-form-item :title="labels.version">
          {{ lotRule.data.version || '-' }}
        </wd-form-item>
        <wd-form-item :title="labels.type">
          {{ getLotRuleMb005Label(lotRule.data.type) }}
        </wd-form-item>
        <wd-form-item :title="labels.pubDate">
          {{ lotRule.data.pubDate || '-' }}
        </wd-form-item>
        <wd-form-item :title="labels.imgs">
          <view v-if="imgList.length" class="img-list">
            <image
              v-for="(url, index) in imgList"
              :key="`${url}-${index}`"
              class="img-list__item"
              :src="url"
              mode="aspectFit"
              @click="previewImgs(index)"
            />
          </view>
          <text v-else>
            -
          </text>
        </wd-form-item>
        <wd-form-item :title="labels.remark">
          {{ lotRule.data.remark || '-' }}
        </wd-form-item>
      </wd-form>

      <view class="section-card">
        <view class="section-card__title">
          {{ labels.itemDetail }}
        </view>
        <view v-if="!itemTableData.length" class="section-card__empty">
          {{ labels.emptyItems }}
        </view>
        <wd-table v-else :data="itemTableData">
          <wd-table-column prop="label" :label="labels.itemPrefix" align="center" :width="140" />
          <wd-table-column prop="type" :label="labels.tableItemType" align="center" :width="120" />
          <wd-table-column prop="config" :label="labels.tableConfig" align="left" :width="360" />
          <wd-table-column prop="remark" :label="labels.remark" align="left" :width="200" />
        </wd-table>
      </view>

      <view v-if="previewSegments.length" class="section-card">
        <view class="section-card__title">
          {{ labels.rulePreview }}
        </view>
        <view class="rule-preview__bar">
          <text
            v-for="(segment, index) in previewSegments"
            :key="segment.key"
            class="rule-preview__segment"
          >
            <text
              class="rule-preview__value"
              :class="[`is-${segment.type || 'dict'}`, { 'is-space': segment.isSpace }]"
            >
              {{ segment.displayValue || segment.value }}
            </text>
            <text v-if="index < previewSegments.length - 1" class="rule-preview__split" />
          </text>
        </view>
        <view v-if="previewText" class="rule-preview__example">
          {{ labels.fullExample }}{{ previewText }}
        </view>
        <view class="rule-preview__detail">
          <view
            v-for="segment in previewSegments"
            :key="`detail-${segment.key}`"
            class="rule-preview__item"
          >
            <view class="rule-preview__box" :class="`is-${segment.type || 'dict'}`">
              <view class="rule-preview__label">
                {{ segment.label || labels.emptyItemLabel }}
              </view>
              <view
                v-if="segment.dictText"
                class="rule-preview__dict"
                :class="{ 'is-remark': segment.showRemark }"
              >
                {{ segment.dictText }}
              </view>
            </view>
          </view>
        </view>
      </view>
    </template>
  </view>
</template>

<style lang="scss" scoped>
.lot-rule-detail {
  min-height: 100%;
  padding-bottom: 32rpx;
}

.section-card {
  margin: 16rpx 24rpx 0;
  padding: 24rpx;
  background-color: var(--wot-color-bg);
  border: 1px solid var(--wot-border-light);
  border-radius: 12rpx;
}

.section-card__title {
  margin-bottom: 20rpx;
  font-size: 28rpx;
  font-weight: 600;
  color: #303133;
}

.section-card__empty {
  font-size: 24rpx;
  color: #909399;
}

.img-list {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  width: 100%;
}

.img-list__item {
  width: 100%;
  height: 360rpx;
  display: block;
  border-radius: 8rpx;
  background: #f5f5f5;
}

.match-guide {
  background-color: #f4f8ff;
  border-color: #c6dbff;
}

.match-guide__line {
  margin-bottom: 20rpx;
  font-size: 24rpx;
  line-height: 1.6;
  color: #606266;
  word-break: break-all;
}

.rule-preview__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  min-height: 72rpx;
  padding: 16rpx;
  background-color: #fff7cc;
  border: 1px solid #f2e58d;
  border-radius: 8rpx;
}

.rule-preview__segment {
  display: inline-flex;
  align-items: center;
}

.rule-preview__value {
  min-width: 20rpx;
  padding: 6rpx 12rpx;
  font-size: 28rpx;
  font-weight: 600;
  color: #303133;
  border-radius: 6rpx;

  &.is-date {
    color: #409eff;
    background-color: #ecf5ff;
    border: 1px solid #b3d8ff;
  }

  &.is-space {
    min-width: 48rpx;
    font-size: 22rpx;
    font-weight: 500;
    color: #909399;
    background-color: #f4f4f5;
    border: 1px solid #d3d4d6;
  }

  &.is-dict {
    color: #e6a23c;
    background-color: #fdf6ec;
    border: 1px solid #f5dab1;
  }
}

.rule-preview__split {
  width: 8rpx;
}

.rule-preview__example {
  margin-top: 16rpx;
  font-size: 24rpx;
  line-height: 1.5;
  color: #606266;
  word-break: break-all;
}

.rule-preview__detail {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  margin-top: 20rpx;
}

.rule-preview__item {
  flex: 1 1 200rpx;
  min-width: 200rpx;
}

.rule-preview__box {
  min-height: 120rpx;
  padding: 16rpx;
  text-align: center;
  background-color: #fff;
  border: 1px solid #dcdfe6;
  border-radius: 8rpx;

  &.is-date {
    background-color: #ecf5ff;
    border-color: #b3d8ff;
  }

  &.is-space {
    background-color: #f4f4f5;
    border-color: #d3d4d6;
  }

  &.is-dict {
    background-color: #fdf6ec;
    border-color: #f5dab1;
  }
}

.rule-preview__label {
  font-size: 24rpx;
  font-weight: 600;
  color: #303133;
  word-break: break-all;
}

.rule-preview__dict {
  margin-top: 8rpx;
  font-size: 22rpx;
  line-height: 1.5;
  color: #606266;
  word-break: break-all;

  &.is-remark {
    color: #303133;
    font-weight: 500;
  }
}
</style>
