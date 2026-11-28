import { db } from '../database/firebase';
import {
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';

export const USERNAME_REGEX = /^[a-z0-9._]{3,30}$/;

export function sanitizeUsernameInput(text = '') {
  return text.replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '');
}

/**
 * Verifica se um @username é válido e está disponível para o `userId` informado.
 */
export async function checkUsernameAvailability(userId, rawUsername) {
  const clean = sanitizeUsernameInput(rawUsername.trim());

  if (clean.length < 3) {
    return { available: false, clean, error: 'O @username deve ter pelo menos 3 caracteres.' };
  }
  if (!USERNAME_REGEX.test(clean)) {
    return {
      available: false,
      clean,
      error: 'Use apenas letras minúsculas, números, ponto (.) ou underline (_).',
    };
  }

  const snap = await getDocs(query(collection(db, 'users'), where('username', '==', clean)));
  const takenByOther = snap.docs.some((d) => d.id !== userId);

  if (takenByOther) {
    return { available: false, clean, error: `O @${clean} já está em uso por outra pessoa.` };
  }

  return { available: true, clean, error: null };
}

/**
 * Atualiza os dados públicos do perfil no Firestore e propaga novo @username / nome para os posts do usuário.
 */
export async function saveUserProfileChanges(userId, updates, previousUser = {}) {
  const payload = {};

  if (typeof updates.username === 'string') {
    const check = await checkUsernameAvailability(userId, updates.username);
    if (!check.available) {
      throw new Error(check.error);
    }
    payload.username = check.clean;
  }

  if (typeof updates.nome === 'string') {
    const trimmedName = updates.nome.trim();
    if (!trimmedName) {
      throw new Error('O nome de exibição não pode ficar vazio.');
    }
    payload.nome = trimmedName;
  }

  if (typeof updates.bio === 'string') payload.bio = updates.bio.trim();
  if (typeof updates.estilo === 'string') payload.estilo = updates.estilo.trim();
  if (typeof updates.localizacao === 'string') payload.localizacao = updates.localizacao.trim();
  if (typeof updates.website === 'string') payload.website = updates.website.trim();
  if (typeof updates.showStyleBadge === 'boolean') payload.showStyleBadge = updates.showStyleBadge;
  if (typeof updates.allowShare === 'boolean') payload.allowShare = updates.allowShare;

  await updateDoc(doc(db, 'users', userId), payload);

  // Propaga alterações de @username ou nome nos posts da Vitrine do usuário
  const usernameChanged = payload.username && payload.username !== previousUser?.username;
  const nameChanged = payload.nome && payload.nome !== previousUser?.nome;

  if (usernameChanged || nameChanged) {
    try {
      const postsSnap = await getDocs(query(collection(db, 'posts'), where('userid', '==', userId)));
      const postPatch = {};
      if (payload.username) postPatch.username = payload.username;
      if (payload.nome) postPatch.nome = payload.nome;

      await Promise.all(
        postsSnap.docs.map((postDoc) => updateDoc(doc(db, 'posts', postDoc.id), postPatch))
      );
    } catch (e) {
      console.log('Aviso ao propagar username nos posts:', e);
    }
  }

  return payload;
}
