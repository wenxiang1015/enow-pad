/**
 * Detect landscape (windowWidth > windowHeight).
 * Works on H5 / App; updates on resize / orientation change.
 */
export function useIsLandscape() {
  const isLandscape = ref(false)

  function updateIsLandscape() {
    try {
      const info = typeof uni.getWindowInfo === 'function'
        ? uni.getWindowInfo()
        : uni.getSystemInfoSync()
      const width = Number(info.windowWidth || 0)
      const height = Number(info.windowHeight || 0)
      isLandscape.value = width > height
    }
    catch {
      isLandscape.value = false
    }
  }

  // Sync init so first paint already uses the correct column count.
  updateIsLandscape()

  onMounted(() => {
    updateIsLandscape()
    // #ifdef H5
    window.addEventListener('resize', updateIsLandscape)
    // #endif
    if (typeof uni.onWindowResize === 'function') {
      uni.onWindowResize(updateIsLandscape)
    }
  })

  onUnmounted(() => {
    // #ifdef H5
    window.removeEventListener('resize', updateIsLandscape)
    // #endif
    if (typeof uni.offWindowResize === 'function') {
      uni.offWindowResize(updateIsLandscape)
    }
  })

  return {
    isLandscape,
    updateIsLandscape,
  }
}
