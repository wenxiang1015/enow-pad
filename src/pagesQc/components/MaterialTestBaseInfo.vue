<script setup lang="ts">
import type {
  QcMaterialTestBcItem,
  QcMaterialTestContentItem,
  QcMaterialTesting,
} from '@/types/qc/materialTesting'
import { computed } from 'vue'
import { formatDateParam, getDictLabel, getDictLabels } from '@/utils/tools'

const props = defineProps<{
  form: QcMaterialTesting
  bcpArray?: QcMaterialTestContentItem[]
  bcArray?: QcMaterialTestBcItem[]
}>()

const MB005_OPTIONS = [
  { label: '包材', value: '104' },
  { label: '半成品', value: '103' },
  { label: '裸装品', value: '102' },
  { label: '成品', value: '101' },
]

const RESOURCE_TYPE_OPTIONS = [
  { label: '项目三级订单', value: '0' },
  { label: '物料测试申请', value: '1' },
]

const formatDay = (value?: string) => {
  const text = formatDateParam(value)
  return text || '-'
}

const resourceTypeLabel = (resourceType?: string) => {
  return RESOURCE_TYPE_OPTIONS.find(i => i.value === resourceType)?.label || resourceType || '-'
}

/** 关联单据标签：物料测试申请 / 三级订单 */
const formDocLabel = computed(() => {
  return props.form.resourceType === '1' ? '物料测试申请' : '三级订单'
})

/** 关联单据展示值 */
const formDocValue = computed(() => {
  const form = props.form
  if (form.resourceType === '1')
    return form.formId != null ? String(form.formId) : '-'
  return form.orderCode || (form.formId != null ? String(form.formId) : '-')
})

const mb005Label = (value?: string) => {
  if (!value)
    return ''
  return MB005_OPTIONS.find(i => i.value === value)?.label || value
}

const materialCategoryText = (item: QcMaterialTestBcItem) => {
  if (!item.mb005)
    return '-'
  const parts: string[] = [mb005Label(item.mb005)]
  if (item.mb005 === '104') {
    if (item.type)
      parts.push(getDictLabel('project_bc_type', item.type) || item.type)
    if (item.zrqType)
      parts.push(getDictLabel('bc-zrq', item.zrqType) || item.zrqType)
    const allocatorVals = Array.isArray(item.allocator)
      ? item.allocator
      : (typeof item.allocator === 'string' && item.allocator
          ? item.allocator.split(',')
          : [])
    if (allocatorVals.length) {
      const text = getDictLabels('bc-fpq', allocatorVals.join(','))
      if (text)
        parts.push(text)
    }
  }
  return parts.filter(Boolean).join('/') || '-'
}

const sizeText = (item: QcMaterialTestBcItem) => {
  const l = item.length ?? '-'
  const w = item.width ?? '-'
  const h = item.height ?? '-'
  if (l === '-' && w === '-' && h === '-')
    return '-'
  return `${l} * ${w} * ${h}`
}

const attrLabel = (value?: string) => {
  if (!value)
    return '-'
  if (value === '0')
    return '自制'
  if (value === '1')
    return '外购'
  if (value === '3')
    return '客指代采'
  return getDictLabel('PRODUCT_PROPERTIES', value) || value
}

const contentRows = computed(() => props.bcpArray || [])
const bcRows = computed(() => props.bcArray || [])
</script>

<template>
  <view class="material-test-base">
    <view class="meta-grid">
      <view class="meta-item">
        <text class="meta-label">
          测试类型
        </text>
        <text class="meta-value">
          {{ getDictLabel('qc_material_test_type', form.type || '') || '-' }}
        </text>
      </view>
      <view class="meta-item">
        <text class="meta-label">
          来源
        </text>
        <text class="meta-value">
          {{ resourceTypeLabel(form.resourceType) }}
        </text>
      </view>
      <view class="meta-item">
        <text class="meta-label">
          {{ formDocLabel }}
        </text>
        <text class="meta-value">
          {{ formDocValue }}
        </text>
      </view>
      <view class="meta-item">
        <text class="meta-label">
          实验室编码
        </text>
        <text class="meta-value">
          {{ form.labCode || '-' }}
        </text>
      </view>
      <view class="meta-item">
        <text class="meta-label">
          产品名称
        </text>
        <text class="meta-value">
          {{ form.productName || '-' }}
        </text>
      </view>
      <view v-if="form.itemName" class="meta-item">
        <text class="meta-label">
          色号
        </text>
        <text class="meta-value">
          {{ form.itemName }}
        </text>
      </view>
      <view v-if="form.spec" class="meta-item">
        <text class="meta-label">
          规格
        </text>
        <text class="meta-value">
          {{ form.spec }}
        </text>
      </view>
      <view class="meta-item">
        <text class="meta-label">
          开始日期
        </text>
        <text class="meta-value">
          {{ formatDay(form.startDate) }}
        </text>
      </view>
      <view class="meta-item">
        <text class="meta-label">
          结束日期
        </text>
        <text class="meta-value">
          {{ formatDay(form.endDate) }}
        </text>
      </view>
      <view class="meta-item">
        <text class="meta-label">
          标准类型
        </text>
        <text class="meta-value">
          {{ getDictLabel('qc_standard_type', form.standardType || '') || '-' }}
        </text>
      </view>
      <view v-if="['xrx', 'tm', 'sz'].includes(form.type || '')" class="meta-item">
        <text class="meta-label">
          下次测试日期
        </text>
        <text class="meta-value">
          {{ formatDay(form.nextDate) }}
        </text>
      </view>
      <view v-if="form.type === 'bzfh'" class="meta-item">
        <text class="meta-label">
          测试目的
        </text>
        <text class="meta-value">
          {{ getDictLabel('test_phase', form.testPhase || '') || '-' }}
        </text>
      </view>
      <view v-if="form.type === 'gzl'" class="meta-item">
        <text class="meta-label">
          灌装量类型
        </text>
        <text class="meta-value">
          {{ getDictLabel('qc_gzl_type', form.gzlType || '') || '-' }}
        </text>
      </view>
    </view>

    <view class="section-title">
      内容物信息
    </view>
    <view v-if="!contentRows.length" class="empty-tip">
      暂无内容物信息
    </view>
    <wd-table v-else :data="contentRows" :height="220">
      <wd-table-column prop="labNo" label="实验室编码" align="center" :width="140" />
      <wd-table-column prop="resource" label="料体来源" align="center" :width="120">
        <template #value="{ row }">
          {{ getDictLabel('production_material_resource', row.resource) || '-' }}
        </template>
      </wd-table-column>
      <wd-table-column prop="batchNo" label="批号" align="center" :width="120" />
      <wd-table-column prop="gravity" label="比重" align="center" :width="80" />
      <wd-table-column prop="jhl" label="净含量" align="center" :width="100" />
      <wd-table-column prop="gzfw" label="灌装范围" align="center" :width="100" />
      <wd-table-column prop="ywx" label="液位线" align="center" :width="100" />
      <wd-table-column prop="remark" label="备注" :width="160" />
    </wd-table>

    <view class="section-title">
      包材信息
    </view>
    <view v-if="!bcRows.length" class="empty-tip">
      暂无包材信息
    </view>
    <wd-table v-else :data="bcRows" :height="260">
      <wd-table-column prop="name" label="品名" :width="220" />
      <wd-table-column prop="mb005" label="类别" :width="180">
        <template #value="{ row }">
          {{ materialCategoryText(row) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="mb008" label="物料属性" align="center" :width="100">
        <template #value="{ row }">
          {{ attrLabel(row.mb008) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="materialType" label="包装材质" align="center" :width="100">
        <template #value="{ row }">
          {{ getDictLabel('BZCL', row.materialType) || '-' }}
        </template>
      </wd-table-column>
      <wd-table-column prop="spec" label="规格" align="center" :width="100" />
      <wd-table-column prop="erpCode" label="erp编码" align="center" :width="120" />
      <wd-table-column prop="size" label="尺寸" align="center" :width="140">
        <template #value="{ row }">
          {{ sizeText(row) }}
        </template>
      </wd-table-column>
      <wd-table-column prop="ecgy" label="二次工艺" align="center" :width="100" />
      <wd-table-column prop="nums" label="数量" align="center" :width="80" />
      <wd-table-column prop="remark" label="备注" :width="140" />
    </wd-table>
  </view>
</template>

<style scoped lang="scss">
.material-test-base {
  margin-bottom: 4px;
}

.meta-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-bottom: 12px;
}

.meta-item {
  display: flex;
  min-width: 200px;
  gap: 8px;
  font-size: 13px;
}

.meta-label {
  flex-shrink: 0;
  color: var(--wot-text-secondary, #666);
}

.meta-value {
  color: var(--wot-text-main, #333);
  word-break: break-all;
}

.section-title {
  margin: 12px 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--wot-text-main, #333);
}

.empty-tip {
  padding: 16px 0;
  text-align: center;
  color: var(--wot-text-secondary, #999);
  font-size: 13px;
}
</style>
