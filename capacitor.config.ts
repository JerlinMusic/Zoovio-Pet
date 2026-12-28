// Zoovio Pet — app móvil SOLO para propietarios (Android/iOS).
// Clínicas y tiendas siguen en la versión de escritorio; esta configuración
// no habilita paneles de clínica, tienda ni administración.
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'co.zoovio.pet',
  appName: 'Zoovio Pet',
  webDir: 'dist',
  backgroundColor: '#183f33',
  server: {
    // La app carga el build local; nunca una URL remota de producción.
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: 'automatic',
    limitsNavigationsToAppBoundDomains: true,
  },
  experimental: {
    ios: {
      spm: {
        swiftToolsVersion: '6.1',
        packageTraits: {
          '@capacitor-firebase/authentication': ['Google', 'Facebook'],
        },
        packageOptions: {
          '@capacitor-firebase/app-check': { symlink: true },
        },
      },
    },
  },
  plugins: {
    FirebaseAuthentication: {
      providers: ['google.com', 'microsoft.com', 'facebook.com'],
      skipNativeAuth: false,
    },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#183f33',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#183f33',
    },
  },
};

export default config;
