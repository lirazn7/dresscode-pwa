import { Platform, Alert } from 'react-native';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import * as AuthSession from 'expo-auth-session';
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../database/firebase';

WebBrowser.maybeCompleteAuthSession();

const extra = Constants.expoConfig?.extra || {};
const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || extra.googleWebClientId || '';
const GOOGLE_ANDROID_CLIENT_ID = extra.googleAndroidClientId || '';

export async function signInWithGoogleNative(idToken) {
  const credential = GoogleAuthProvider.credential(idToken);
  const userCredential = await signInWithCredential(auth, credential);
  return ensureUserProfile(userCredential.user);
}

export async function signInWithGoogleWeb() {
  const provider = new GoogleAuthProvider();
  provider.addScope('profile');
  provider.addScope('email');
  const userCredential = await signInWithPopup(auth, provider);
  return ensureUserProfile(userCredential.user);
}

async function ensureUserProfile(firebaseUser) {
  const userRef = doc(db, 'users', firebaseUser.uid);
  const userSnap = await getDoc(userRef);

  if (userSnap.exists()) {
    const profile = userSnap.data();
    // Garante o mapeamento público @username -> e-mail (contas antigas
    // ainda não têm esse documento).
    try { await ensureUsernameMapping(firebaseUser.uid, profile.username, profile.email || firebaseUser.email); } catch (_) {}
    return profile;
  }

  const email = firebaseUser.email || '';
  const baseUsername =
    email.split('@')[0]?.replace(/[^a-z0-9_]/gi, '').toLowerCase() || 'user';
  const displayName = firebaseUser.displayName || baseUsername;

  const userData = {
    uid: firebaseUser.uid,
    nome: displayName,
    username: `${baseUsername}_${firebaseUser.uid.slice(0, 5)}`,
    email: email.toLowerCase(),
    role: 'user',
    avatar_url: firebaseUser.photoURL || null,
    createdAt: new Date().toISOString(),
  };

  await setDoc(userRef, userData);
  try { await ensureUsernameMapping(firebaseUser.uid, userData.username, userData.email); } catch (_) {}
  return userData;
}

// Mapeamento público @username -> e-mail, para o login por @username
// funcionar antes de existir uma sessão: a coleção 'users' só pode ser
// lida por quem já está logado (firestore.rules), então o app resolve o
// username nesta coleção, que tem leitura pública e guarda só uid e e-mail.
export async function ensureUsernameMapping(uid, username, email) {
  if (!uid || !username || !email) return;
  const cleanUsername = String(username).trim().toLowerCase();
  await setDoc(doc(db, 'usernames', cleanUsername), { uid, email: String(email).trim().toLowerCase() }, { merge: true });
}

function useGoogleAuthRequestNative() {
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: GOOGLE_WEB_CLIENT_ID || 'placeholder-web-client-id',
    webClientId: GOOGLE_WEB_CLIENT_ID || 'placeholder-web-client-id',
    iosClientId: GOOGLE_WEB_CLIENT_ID || 'placeholder-ios-client-id',
    androidClientId: GOOGLE_ANDROID_CLIENT_ID || GOOGLE_WEB_CLIENT_ID || 'placeholder-android-client-id',
    redirectUri: AuthSession.makeRedirectUri({
      scheme: 'dresscode',
    }),
  });
  return [request, response, promptAsync];
}

function useGoogleAuthRequestWeb() {
  return [null, null, async () => null];
}

// Na Web o Firebase usa signInWithPopup nativamente sem exigir GOOGLE_WEB_CLIENT_ID no expo-auth-session
export const useGoogleAuthRequest =
  Platform.OS === 'web' ? useGoogleAuthRequestWeb : useGoogleAuthRequestNative;

export async function handleGoogleSignIn(promptAsync) {
  try {
    if (Platform.OS === 'web') {
      return await signInWithGoogleWeb();
    }

    if (!GOOGLE_WEB_CLIENT_ID) {
      Alert.alert(
        'Configuração necessária',
        'Adicione GOOGLE_WEB_CLIENT_ID no arquivo .env (Firebase Console > Authentication > Google > Web client ID).'
      );
      return null;
    }

    const result = await promptAsync();
    if (result?.type === 'success' && result.params?.id_token) {
      return await signInWithGoogleNative(result.params.id_token);
    }
    return null;
  } catch (error) {
    console.error('Google sign-in error:', error);
    Alert.alert('Erro', 'Não foi possível entrar com o Google. Tente novamente.');
    return null;
  }
}
}
