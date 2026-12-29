/**
 * Abstraksi plugin native Capacitor (Camera, Gallery, Network, StatusBar, SplashScreen, Back Button).
 *
 * Aman dipakai di Web / Netlify: bila berjalan di browser biasa tanpa Capacitor runtime,
 * seluruh helper otomatis fallback ke Web API standar tanpa memerlukan impor statis
 * ke paket @capacitor/* saat build web.
 */

interface CapacitorPluginRegistry {
  Camera?: {
    getPhoto: (options: {
      quality?: number;
      allowEditing?: boolean;
      resultType: 'DataUrl' | 'Uri' | 'Base64';
      source: 'CAMERA' | 'PHOTOS' | 'PROMPT';
      width?: number;
      correctOrientation?: boolean;
    }) => Promise<{ dataUrl?: string; format?: string }>;
  };
  Network?: {
    getStatus: () => Promise<{ connected: boolean; connectionType?: string }>;
    addListener: (
      eventName: 'networkStatusChange',
      cb: (status: { connected: boolean; connectionType?: string }) => void
    ) => Promise<{ remove: () => Promise<void> }>;
  };
  StatusBar?: {
    setStyle: (options: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }) => Promise<void>;
    setBackgroundColor: (options: { color: string }) => Promise<void>;
  };
  SplashScreen?: {
    hide: (options?: { fadeOutDuration?: number }) => Promise<void>;
  };
  App?: {
    exitApp: () => Promise<void>;
    addListener: (
      eventName: 'backButton',
      cb: (data: { canGoBack: boolean }) => void
    ) => Promise<{ remove: () => Promise<void> }>;
  };
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: CapacitorPluginRegistry;
}

function getCapacitor(): CapacitorGlobal | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  return cap || null;
}

export function isNativeApp(): boolean {
  try {
    return Boolean(getCapacitor()?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function getRuntimePlatform(): 'android' | 'ios' | 'web' {
  const plat = getCapacitor()?.getPlatform?.();
  if (plat === 'android' || plat === 'ios') return plat;
  return 'web';
}

function dataUrlToFile(dataUrl: string, fileName: string): File | null {
  try {
    const [header, base64] = dataUrl.split(',');
    if (!header || !base64) return null;
    const match = header.match(/data:([^;]+)/i);
    const mime = match ? match[1] : 'image/jpeg';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], fileName, { type: mime });
  } catch {
    return null;
  }
}

/**
 * Mengambil foto dari kamera atau galeri native via Capacitor Camera (jika tersedia).
 * Mengembalikan null bila berjalan di Web atau user membatalkan agar caller bisa fallback ke <input type="file">.
 */
export async function pickNativePhoto(source: 'CAMERA' | 'PHOTOS'): Promise<File | null> {
  const camera = getCapacitor()?.Plugins?.Camera;
  if (!isNativeApp() || !camera) return null;

  try {
    const photo = await camera.getPhoto({
      quality: 82,
      allowEditing: false,
      resultType: 'DataUrl',
      source,
      width: 1440,
      correctOrientation: true,
    });
    if (!photo.dataUrl) return null;
    const ext = photo.format || 'jpeg';
    const name = `${source === 'CAMERA' ? 'kamera' : 'galeri'}-${Date.now()}.${ext}`;
    return dataUrlToFile(photo.dataUrl, name);
  } catch {
    return null;
  }
}

/** Sinkronisasi warna status bar native Android dengan tema Light/Dark */
export async function syncNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  const statusBar = getCapacitor()?.Plugins?.StatusBar;
  if (!isNativeApp() || !statusBar) return;
  try {
    await statusBar.setStyle({ style: theme === 'dark' ? 'DARK' : 'DARK' });
    await statusBar.setBackgroundColor({
      color: theme === 'dark' ? '#0F172A' : '#1D4ED8',
    });
  } catch {
    // ignore on unsupported devices
  }
}

/** Sembunyikan splash screen native setelah boot aplikasi selesai */
export async function hideNativeSplash(): Promise<void> {
  const splash = getCapacitor()?.Plugins?.SplashScreen;
  if (!isNativeApp() || !splash) return;
  try {
    await splash.hide({ fadeOutDuration: 250 });
  } catch {
    // ignore
  }
}

/** Pantau status jaringan (gabungan Capacitor Network + Web navigator.onLine) */
export function subscribeNetworkStatus(onChange: (online: boolean) => void): () => void {
  const handleOnline = () => onChange(true);
  const handleOffline = () => onChange(false);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  let removeNative: (() => Promise<void>) | null = null;
  const network = getCapacitor()?.Plugins?.Network;
  if (isNativeApp() && network) {
    void network
      .getStatus()
      .then((st) => onChange(Boolean(st.connected)))
      .catch(() => {});
    void network
      .addListener('networkStatusChange', (st) => onChange(Boolean(st.connected)))
      .then((handle) => {
        removeNative = handle.remove;
      })
      .catch(() => {});
  }

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    if (removeNative) {
      void removeNative().catch(() => {});
    }
  };
}

/** Handler tombol Back fisik Android pada APK Capacitor */
export function subscribeAndroidBackButton(onBack: () => boolean): () => void {
  const appPlugin = getCapacitor()?.Plugins?.App;
  if (!isNativeApp() || !appPlugin) return () => {};

  let removeNative: (() => Promise<void>) | null = null;
  void appPlugin
    .addListener('backButton', () => {
      const handled = onBack();
      if (!handled) {
        void appPlugin.exitApp().catch(() => {});
      }
    })
    .then((handle) => {
      removeNative = handle.remove;
    })
    .catch(() => {});

  return () => {
    if (removeNative) {
      void removeNative().catch(() => {});
    }
  };
}
