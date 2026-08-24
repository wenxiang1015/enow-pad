<script setup lang="ts">
onLaunch(() => {
  // #ifdef APP-PLUS
  uni.loadFontFace({
    family: 'ali-icon',
    source: 'url("/static/iconfont/iconfont.ttf")',
    global: true,
  })
  // #endif
})
</script>

<style lang="scss">
@use '@wot-ui/ui/styles/theme/index.scss' as *;
@import "@/static/iconfont/iconfont.css";
.page-wraper {
  min-height: calc(100vh - var(--window-top));
  box-sizing: border-box;
  background: var(--wot-filled-content);
}
// .wot-theme-dark.page-wraper {
//   background: #222;
// }
</style>
