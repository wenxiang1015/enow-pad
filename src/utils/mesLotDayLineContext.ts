import type { MesLotDayLine } from '@/types/production/mesLotDayLine'

export function resolveDayLineId(payload: MesLotDayLine | number | undefined | null): number | undefined {
  if (typeof payload === 'number')
    return Number.isFinite(payload) && payload > 0 ? payload : undefined
  const id = Number(payload?.id)
  return Number.isFinite(id) && id > 0 ? id : undefined
}

export function dayLineContextDisplay(line: Partial<MesLotDayLine>) {
  return {
    equipmentNo: line.lineNo || '-',
    lotNo: line.lotNo || '-',
    batchNumber: line.lotCode || '-',
    itemCode: line.productNo || '-',
    itemName: line.productName || '-',
  }
}
