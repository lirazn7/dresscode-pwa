import { initializeApp, getApps } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra || {};

const resolvedApiKey =
  process.env.EXPO_PUBLIC_FIREBASE_API_KEY || extra.firebaseApiKey || '';

export const isFirebaseConfigured = Boolean(
  resolvedApiKey && resolvedApiKey !== 'placeholder-configure-seu-env'
);

const firebaseConfig = {
  apiKey: resolvedApiKey || 'placeholder-configure-seu-env',
  authDomain:
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    extra.firebaseAuthDomain ||
    'dressc0de.firebaseapp.com',
  projectId:
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ||
    extra.firebaseProjectId ||
    'dressc0de',
  storageBucket:
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    extra.firebaseStorageBucket ||
    'dressc0de.firebasestorage.app',
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ||
    extra.firebaseMessagingSenderId ||
    '818084037811',
  appId:
    process.env.EXPO_PUBLIC_FIREBASE_APP_ID ||
    extra.firebaseAppId ||
    '1:818084037811:web:eecf7bf925b83f1f35dcc6',
  measurementId:
    process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID ||
    extra.firebaseMeasurementId ||
    'G-NK06DF0KJW',
};

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
