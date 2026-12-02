export interface QcMaterialTesting {
  id?: number
  type?: string
  code?: string
  projectId?: number
  projectNo?: string
  orderId?: number
  orderCode?: string
  /** 0=项目三级订单 1=物料测试申请 */
  resourceType?: string
  formId?: number
  formName?: string
  labCode?: string
  productName?: string
  /** 色号/香型 */
  itemName?: string
  /** 规格 */
  spec?: string
  qrCode?: string
  standardType?: string
  startDate?: string
  endDate?: string
  nextDate?: string
  /** 0进行中 1已完成 2暂停 */
  stage?: string
  testPhase?: string
  gzlType?: string
  conclusion?: string
  status?: string
  fqUser?: string
  fqTime?: string
  shUser?: string
  shTime?: string
  rejectReason?: string
  createBy?: string
  createTime?: string
  remark?: string
  /** JSON: content items */
  bcpArray?: string
  /** JSON: packaging items */
  bcArray?: string
  /** JSON: test detail. xrx is { colArray, dataArray } */
  text?: string
  imgs?: string
  files?: string
}

export interface QcMaterialTestContentItem {
  id?: string
  labNo?: string
  resource?: string
  batchNo?: string
  gravity?: string | number | null
  jhl?: string
  gzfw?: string
  ywx?: string
  img?: string
  remark?: string
}

export interface QcMaterialTestBcItem {
  id?: string
  name?: string
  mb005?: string
  type?: string
  zrqType?: string
  allocator?: string[] | string
  mb008?: string
  materialType?: string
  erpCode?: string
  spec?: string
  length?: string | number | null
  width?: string | number | null
  height?: string | number | null
  ecgy?: string
  nums?: string | number | null
  remark?: string
}

export interface QcMaterialTestColItem {
  label?: string
  recordUser?: string | null
  recordTime?: string | null
}

export interface QcMaterialTestXrxObsItem {
  label?: string
  code?: string
  [key: string]: unknown
}

export interface QcMaterialTestXrxGroup {
  project?: string
  method?: string
  standard?: string
  rowspan?: number
  array?: QcMaterialTestXrxObsItem[]
}

export interface QcMaterialTestXrxText {
  colArray?: QcMaterialTestColItem[]
  dataArray?: QcMaterialTestXrxGroup[]
}

/** 涂抹测试行：nums / temperature / img / c0 c1... */
export interface QcMaterialTestTmRow {
  nums?: string | number | null
  temperature?: string | number | null
  img?: string | null
  [key: string]: unknown
}

export interface QcMaterialTestTmText {
  colArray?: QcMaterialTestColItem[]
  dataArray?: QcMaterialTestTmRow[]
}
