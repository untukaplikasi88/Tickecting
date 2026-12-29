// Konfigurasi Capacitor untuk membungkus build Vite (dist/) menjadi APK Android
// Instal plugin saat hendak build APK:
//   npm install @capacitor/core @capacitor/cli @capacitor/android
//   npm install @capacitor/camera @capacitor/network @capacitor/status-bar @capacitor/splash-screen @capacitor/app

export interface CapacitorConfigShape {
  appId: string;
  appName: string;
  webDir: string;
  bundledWebRuntime?: boolean;
  server?: {
    androidScheme?: 'https' | 'http';
    cleartext?: boolean;
  };
  plugins?: {
    SplashScreen?: {
      launchShowDuration?: number;
      launchAutoHide?: boolean;
      backgroundColor?: string;
      androidScaleType?: string;
      showSpinner?: boolean;
    };
    StatusBar?: {
      style?: 'DARK' | 'LIGHT' | 'DEFAULT';
      backgroundColor?: string;
      overlaysWebView?: boolean;
    };
  };
  android?: {
    allowMixedContent?: boolean;
    backgroundColor?: string;
  };
}

const config: CapacitorConfigShape = {
  appId: 'com.itopslog.app',
  appName: 'IT Ops Log',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#0F172A',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#1D4ED8',
      overlaysWebView: false,
    },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0F172A',
  },
};

export default config;
