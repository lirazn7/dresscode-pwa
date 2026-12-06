require('dotenv').config();

module.exports = {
  expo: {
    name: 'DressCode',
    shortName: 'DressCode',
    description: 'Rede social de moda, vitrine de looks (OOTD), closet inteligente e personal stylist com IA.',
    slug: 'dresscode-pwa',
    owner: 'igorzn7',
    version: '1.0.0',
    extra: {
      firebaseApiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '',
      firebaseAuthDomain:
        process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ||
        process.env.FIREBASE_AUTH_DOMAIN ||
        'dressc0de.firebaseapp.com',
      firebaseProjectId:
        process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ||
        process.env.FIREBASE_PROJECT_ID ||
        'dressc0de',
      firebaseStorageBucket:
        process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ||
        process.env.FIREBASE_STORAGE_BUCKET ||
        'dressc0de.firebasestorage.app',
      firebaseMessagingSenderId:
        process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ||
        process.env.FIREBASE_MESSAGING_SENDER_ID ||
        '818084037811',
      firebaseAppId:
        process.env.EXPO_PUBLIC_FIREBASE_APP_ID ||
        process.env.FIREBASE_APP_ID ||
        '1:818084037811:web:eecf7bf925b83f1f35dcc6',
      firebaseMeasurementId:
        process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID ||
        process.env.FIREBASE_MEASUREMENT_ID ||
        'G-NK06DF0KJW',
      googleWebClientId:
        process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || process.env.GOOGLE_WEB_CLIENT_ID || '',
      googleAndroidClientId: process.env.GOOGLE_ANDROID_CLIENT_ID || '',
      openRouterApiKey:
        process.env.EXPO_PUBLIC_OPENROUTER_API_KEY || process.env.OPENROUTER_API_KEY || '',
      eas: {
        projectId: '93a997f2-f3eb-4576-bff6-692d41d21bf2',
      },
    },
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'dark',
    newArchEnabled: false,
    splash: {
      image: './assets/splash-icon.png',
      resizeMode: 'contain',
      backgroundColor: '#2E1B69',
    },
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.dresscode.app',
    },
    android: {
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#2E1B69',
      },
      edgeToEdgeEnabled: true,
      package: 'com.dresscode.app',
    },
    web: {
      name: 'DressCode',
      shortName: 'DressCode',
      lang: 'pt-BR',
      themeColor: '#2E1B69',
      backgroundColor: '#FAF9F7',
      display: 'standalone',
      orientation: 'portrait',
      favicon: './assets/favicon.png',
      bundler: 'metro',
      output: 'single',
    },
    scheme: 'dresscode',
    plugins: ['expo-web-browser'],
  },
};
