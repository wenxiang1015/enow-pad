import type { QcSample } from '@/types/qc/sample'

export interface QcSampleForm extends QcSample {
  conclusion?: string
  errorType?: string
  handleTime?: string
  errorDescription?: string
  handlingComments?: string
  unQualifiedReason?: string
  unQualifiedPhenomenon?: string[] | string
  inspectionUser?: string
  inspectionTime?: string
  unitCode?: string
  supplierCode?: string
  workDate?: string
  e10Remark?: string
}
