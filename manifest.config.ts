/*
 * @Author: weisheng
 * @Date: 2025-08-28 20:59:43
 * @LastEditTime: 2025-11-17 14:28:09
 * @LastEditors: weisheng
 * @Description:
 * @FilePath: /wot-starter/manifest.config.ts
 * 记得注释
 */
import { defineManifestConfig } from '@uni-helper/vite-plugin-uni-manifest'

export default defineManifestConfig({
  'name': '宜侬',
  'appid': '__UNI__C8090BD',
  'description': '',
  'versionName': '1.0.0',
  'versionCode': '100',
  'transformPx': false,
  /* 5+App特有相关 */
  'app-plus': {
    usingComponents: true,
    nvueStyleCompiler: 'uni-app',
    compilerVersion: 3,
    splashscreen: {
      alwaysShowBeforeRender: true,
      waiting: true,
      autoclose: true,
      delay: 0,
    },
    screenOrientation: [
      'portrait-primary',
      'portrait-secondary',
      'landscape-primary',
      'landscape-secondary',
    ],
    /* 模块配置 */
    modules: {
      Barcode: {},
      Bluetooth: {},
      Camera: {},
    },
    /* 应用发布信息 */
    distribute: {
      /* android打包配置 */
      android: {
        permissions: [
          '<uses-permission android:name="android.permission.CHANGE_NETWORK_STATE"/>',
          '<uses-permission android:name="android.permission.MOUNT_UNMOUNT_FILESYSTEMS"/>',
          '<uses-permission android:name="android.permission.VIBRATE"/>',
          '<uses-permission android:name="android.permission.READ_LOGS"/>',
          '<uses-permission android:name="android.permission.ACCESS_WIFI_STATE"/>',
          '<uses-feature android:name="android.hardware.camera.autofocus"/>',
          '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>',
          '<uses-permission android:name="android.permission.CAMERA"/>',
          '<uses-permission android:name="android.permission.GET_ACCOUNTS"/>',
          '<uses-permission android:name="android.permission.READ_PHONE_STATE"/>',
          '<uses-permission android:name="android.permission.CHANGE_WIFI_STATE"/>',
          '<uses-permission android:name="android.permission.WAKE_LOCK"/>',
          '<uses-permission android:name="android.permission.FLASHLIGHT"/>',
          '<uses-feature android:name="android.hardware.camera"/>',
          '<uses-permission android:name="android.permission.WRITE_SETTINGS"/>',
          '<uses-permission android:name="android.permission.BLUETOOTH"/>',
          '<uses-permission android:name="android.permission.BLUETOOTH_ADMIN"/>',
          '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>',
          '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>',
          '<uses-permission android:name="android.permission.BLUETOOTH_SCAN"/>',
          '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT"/>',
        ],
      },
      /* 启动图（.9.png 适配横屏平板拉伸；放 src/static 以便打进 App 自定义基座） */
      splashscreen: {
        androidStyle: 'default',
        android: {
          hdpi: 'static/app/splash/YN_480x762.9.png',
          xhdpi: 'static/app/splash/YN_720x1242.9.png',
          xxhdpi: 'static/app/splash/YN_1080x1882.9.png',
        },
      },
      /* 应用图标 */
      icons: {
        android: {
          hdpi: 'static/app/icons/72x72.png',
          xhdpi: 'static/app/icons/96x96.png',
          xxhdpi: 'static/app/icons/144x144.png',
          xxxhdpi: 'static/app/icons/192x192.png',
        },
      },
      /* ios打包配置 */
      ios: {},
      /* SDK配置 */
      sdkConfigs: {},
    },
    nativePlugins: {
      'JCSDK-JCApiModule': {
        __plugin_info__: {
          name: '精臣打印机接入插件',
          description: '精臣系列打印机打印插件',
          platforms: 'Android,iOS',
          url: 'https://ext.dcloud.net.cn/plugin?id=10011',
          android_package_name: '',
          ios_bundle_id: '',
          isCloud: true,
          bought: 1,
          pid: '10011',
          parameters: {},
        },
      },
    },
  },
  /* 快应用特有相关 */
  'quickapp': {},
  /* 小程序特有相关 */
  'mp-weixin': {
    optimization: {
      subPackages: true,
    },
    appid: '',
    setting: {
      urlCheck: false,
    },
    usingComponents: true,
    darkmode: true,
    themeLocation: 'theme.json',
  },
  'app-harmony': {},
  'mp-harmony': {},
  'mp-alipay': {
    usingComponents: true,
    compileOptions: {
      globalObjectMode: 'enable',
      treeShaking: true,
    },
  },
  'mp-baidu': {
    usingComponents: true,
  },
  'mp-toutiao': {
    usingComponents: true,
  },
  'h5': {
    darkmode: true,
    themeLocation: 'theme.json',
  },
  'uniStatistics': {
    enable: false,
  },
  'vueVersion': '3',
})
