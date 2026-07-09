import type { ToastOptions } from '@wot-ui/ui/components/wd-toast/types'
import { defineStore } from 'pinia'

interface GlobalToast {
  toastOptions: ToastOptions
  currentPage: string
}

const defaultOptions: ToastOptions = {
  duration: 2000,
  show: false,
}

let autoCloseTimer: ReturnType<typeof setTimeout> | null = null

export const useGlobalToast = defineStore('global-toast', {
  state: (): GlobalToast => ({
    toastOptions: defaultOptions,
    currentPage: '',
  }),
  getters: {},
  actions: {
    show(option: ToastOptions | string) {
      this.currentPage = getCurrentPath()
      const rawOption = typeof option === 'string' ? { msg: option } : option
      const userClosed = rawOption.closed
      const options = CommonUtil.deepMerge(defaultOptions, rawOption) as ToastOptions
      const duration = options.duration ?? defaultOptions.duration ?? 2000

      if (autoCloseTimer) {
        clearTimeout(autoCloseTimer)
        autoCloseTimer = null
      }

      const { closed: _closed, ...restOptions } = options as ToastOptions & { closed?: () => void }
      this.toastOptions = CommonUtil.deepMerge(restOptions, {
        show: true,
        position: options.position || 'middle',
      }) as ToastOptions

      if (duration > 0) {
        autoCloseTimer = setTimeout(() => {
          autoCloseTimer = null
          this.close()
          userClosed?.()
        }, duration)
      }
    },
    success(option: ToastOptions | string) {
      this.show(CommonUtil.deepMerge({
        iconName: 'success',
        duration: 1500,
      }, typeof option === 'string' ? { msg: option } : option) as ToastOptions)
    },
    error(option: ToastOptions | string) {
      this.show(CommonUtil.deepMerge({
        iconName: 'error',
        direction: 'vertical',
        duration: 2000,
      }, typeof option === 'string' ? { msg: option } : option) as ToastOptions)
    },
    info(option: ToastOptions | string) {
      this.show(CommonUtil.deepMerge({
        iconName: 'info',
        duration: 2000,
      }, typeof option === 'string' ? { msg: option } : option) as ToastOptions)
    },
    warning(option: ToastOptions | string) {
      this.show(CommonUtil.deepMerge({
        iconName: 'warning',
        duration: 2000,
      }, typeof option === 'string' ? { msg: option } : option) as ToastOptions)
    },
    close() {
      if (autoCloseTimer) {
        clearTimeout(autoCloseTimer)
        autoCloseTimer = null
      }
      this.toastOptions = { ...defaultOptions }
      this.currentPage = ''
    },
  },
})
