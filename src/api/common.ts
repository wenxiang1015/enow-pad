import http from '@/utils/request'

/** Baidu OCR accurate_basic response (/common/textRecognition) */
export interface BaiduOcrWordsResult {
  words?: string
}

export interface BaiduOcrResult {
  words_result?: BaiduOcrWordsResult[]
  words_result_num?: number
  log_id?: number
  error_code?: number
  error_msg?: string
  msg?: string
}

/** Upload local image for Baidu OCR text recognition */
export function textRecognition(filePath: string) {
  return http.upload<BaiduOcrResult>('/common/textRecognition', filePath, 'file', {
    timeout: 60000,
  })
}

/** Extract text lines from OCR result */
export function extractOcrWords(res?: BaiduOcrResult | null) {
  const list = res?.words_result
  if (!Array.isArray(list) || !list.length)
    return [] as string[]
  return list
    .map(item => String(item?.words || '').trim())
    .filter(Boolean)
}
