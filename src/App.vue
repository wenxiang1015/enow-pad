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
@use '@/styles/search-form.scss' as *;
@import "@/static/iconfont/iconfont.css";

/* #ifdef H5 */
@font-face {
  font-family: "ali-icon";
  src: url('./static/iconfont/iconfont.woff2') format('woff2'),
    url('./static/iconfont/iconfont.woff') format('woff'),
    url('./static/iconfont/iconfont.ttf') format('truetype');
}
/* #endif */

/* #ifndef H5 */
@font-face {
  font-family: "ali-icon";
  src: url('/static/iconfont/iconfont.woff2') format('woff2'),
    url('/static/iconfont/iconfont.woff') format('woff'),
    url('/static/iconfont/iconfont.ttf') format('truetype');
}
/* #endif */
.page-wraper {
  min-height: calc(100vh - var(--window-top));
  box-sizing: border-box;
  background: var(--wot-filled-content);
}

/* 只读/禁用输入框保持与正文相近的对比度，避免表格内数值难以辨认 */
page,
.wot-theme-light,
.wot-theme-light .wd-root-portal {
  --wot-input-disabled-color: var(--wot-text-main);
  --wot-textarea-disabled-color: var(--wot-text-main);
}

.wd-table {
  .wd-input {
    --wot-input-bg: transparent;
    padding: 0;
    background: transparent;

    .wd-input__inner {
      color: var(--wot-text-main);
      text-align: center;
    }
  }

  .wd-input.is-disabled .wd-input__inner {
    color: var(--wot-text-main);
  }
}
// .wot-theme-dark.page-wraper {
//   background: #222;
// }
</style>
