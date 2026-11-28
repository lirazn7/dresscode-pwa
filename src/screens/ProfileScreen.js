import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, Image, Dimensions,
  TouchableOpacity, ActivityIndicator, Modal, TextInput, Platform, StatusBar, SafeAreaView,
  KeyboardAvoidingView, Alert, RefreshControl
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

// ── COMPACTAÇÃO DE IMAGEM COMPATÍVEL COM WEB PWA E MOBILE ──────────────────
import * as ImagePicker from 'expo-image-picker';
import { encodeUriToBase64DataUrl } from '../utils/imageHelper';

// ── IMPORTAÇÕES DA INFRAESTRUTURA DO GOOGLE CLOUD ───────────────────────────
import { db } from '../database/firebase';
import {
  doc, getDoc, updateDoc, collection, getDocs, query, where, orderBy
} from 'firebase/firestore';
import { toggleFollow } from '../services/postService';
import { useAuth } from '../contexts/AuthContext';

const APP_WIDTH = Math.min(Dimensions.get('window').width, 480);
const COLUMN_WIDTH = (APP_WIDTH - 40) / 2;

export default function ProfileScreen({ route, navigation }) {
  const { refreshUser } = useAuth();
  // Ajuste preventivo de escopo para resgatar IDs tanto de formatos antigos quanto novos (.uid)
  const { profileUser, currentUser } = route.params;
  const currentUserId = currentUser?.uid || currentUser?.id;
  const profileUserId = profileUser?.uid || profileUser?.id;

  const [userPosts, setUserPosts] = useState([]);
  const [stats, setStats] = useState({ posts: 0, followers: 0, following: 0 });

  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(profileUser?.avatar_url || 'https://via.placeholder.com/150');

  const [loading, setLoading] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [editBioText, setEditBioText] = useState('');

  const [isFollowingProfile, setIsFollowingProfile] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Estados para alteração de senha
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Validação estrita se o perfil visualizado pertence ao usuário logado
  const isMyProfile = profileUserId === currentUserId;

  /**
   * 📜 MÉTODO EDUCATIVO - BUSCA DE DADOS NO NOSQL
   * No Firestore, buscamos documentos individuais usando doc() e conjuntos usando queries.
   */
  const fetchProfileData = async (isRefresh = false) => {
    if (!profileUserId) return;
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      // 1. Resgatar dados de perfil (Bio e Avatar) do documento do usuário
      const userDocRef = doc(db, 'users', profileUserId);
      const userSnap = await getDoc(userDocRef);

      if (userSnap.exists()) {
        const userData = userSnap.data();
        setBio(userData.bio || '');
        if (userData.avatar_url) setAvatarUrl(userData.avatar_url);
      }

      // 2. Resgatar a vitrine de posts pessoais de forma cronológica
      const postsRef = collection(db, 'posts');
      const postsQuery = query(
        postsRef,
        where('userid', '==', profileUserId),
        orderBy('createdAt', 'desc')
      );
      const postsSnapshot = await getDocs(postsQuery);

      const postsList = [];
      postsSnapshot.forEach((doc) => {
        postsList.push({ id: doc.id, ...doc.data() });
      });
      setUserPosts(postsList);

      // 3. Contadores agregados NoSQL (Posts, Seguidores, Seguindo)
      const followersQuery = query(collection(db, 'followers'), where('targetId', '==', profileUserId));
      const followingQuery = query(collection(db, 'followers'), where('followerId', '==', profileUserId));

      const followersSnapshot = await getDocs(followersQuery);
      const followingSnapshot = await getDocs(followingQuery);

      setStats({
        posts: postsList.length,
        followers: followersSnapshot.size, // Retorna a contagem exata de documentos encontrados
        following: followingSnapshot.size
      });

      // 4. Se estamos vendo o perfil de outra pessoa, checa se já seguimos ela
      if (!isMyProfile && currentUserId) {
        const relationQuery = query(
          collection(db, 'followers'),
          where('followerId', '==', currentUserId),
          where('targetId', '==', profileUserId)
        );
        const relationSnap = await getDocs(relationQuery);
        setIsFollowingProfile(!relationSnap.empty);
      }

    } catch (error) {
      console.error('Erro ao carregar perfil via Google Cloud:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchProfileData();
  }, [profileUserId]);

  const handlePullToRefresh = () => fetchProfileData(true);

  /**
   * 🤝 SEGUIR / DEIXAR DE SEGUIR
   * Reaproveita a lógica já existente em postService, atualizando a UI de forma otimista.
   */
  const handleToggleFollow = async () => {
    if (isMyProfile || !currentUserId || followLoading) return;

    setFollowLoading(true);
    const wasFollowing = isFollowingProfile;

    // Atualização otimista para resposta instantânea
    setIsFollowingProfile(!wasFollowing);
    setStats((prev) => ({ ...prev, followers: prev.followers + (wasFollowing ? -1 : 1) }));

    const success = await toggleFollow(currentUserId, profileUserId);

    if (!success) {
      // Reverte se a escrita no Firestore falhar
      setIsFollowingProfile(wasFollowing);
      setStats((prev) => ({ ...prev, followers: prev.followers + (wasFollowing ? 1 : -1) }));
      Alert.alert('Erro', 'Não foi possível atualizar o status de seguidor.');
    }
    setFollowLoading(false);
  };

  /**
   * ✍️ ATUALIZAÇÃO DA BIOGRAFIA
   */
  const handleSaveBio = async () => {
    try {
      const userDocRef = doc(db, 'users', profileUserId);
      await updateDoc(userDocRef, { bio: editBioText.trim() });

      setBio(editBioText);
      setIsEditing(false);
    } catch (error) {
      Alert.alert("Erro", "Não foi possível salvar a bio no banco NoSQL.");
    }
  };

  /**
   * 🔒 ALTERAÇÃO DE SENHA DO USUÁRIO
   */
  const handleUpdatePassword = async () => {
    if (!newPassword.trim()) {
      return Alert.alert('Atenção', 'Digite a nova senha.');
    }
    if (newPassword !== confirmPassword) {
      return Alert.alert('Erro', 'As senhas não coincidem.');
    }
    if (newPassword.length < 6) {
      return Alert.alert('Erro', 'A senha deve ter pelo menos 6 caracteres.');
    }

    setPasswordLoading(true);
    try {
      const { updatePassword } = require('firebase/auth');
      const { auth } = require('../database/firebase');
      if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPassword);
        Alert.alert('Sucesso', 'Senha alterada com sucesso!');
        setIsChangingPassword(false);
        setNewPassword('');
        setConfirmPassword('');
      } else {
        Alert.alert('Erro', 'Usuário não autenticado.');
      }
    } catch (error) {
      console.log('Erro ao alterar senha:', error);
      if (error.code === 'auth/requires-recent-login') {
        Alert.alert(
          'Reautenticação necessária',
          'Por segurança, esta operação requer que você faça login novamente recente. Por favor, saia e entre novamente.'
        );
      } else {
        Alert.alert('Erro', 'Não foi possível alterar a senha. Tente novamente.');
      }
    } finally {
      setPasswordLoading(false);
    }
  };

  /**
   * 📸 UPLOAD DE FOTO DE PERFIL INTELIGENTE (BASE64)
   * Eliminamos o uso de buckets pagos convertendo a imagem em texto puro!
   */
  const handleUpdateAvatar = async () => {
    if (!isMyProfile) return;

    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1], // Mantém a proporção quadrada perfeita para avatares circulares
      quality: 0.3,   // Compactação otimizada para o Firestore
    });

    if (!result.canceled) {
      setUploadingAvatar(true);
      try {
        const localUri = result.assets[0].uri;

        const finalAvatarString = await encodeUriToBase64DataUrl(localUri, {
          maxDimension: 380,
          quality: 0.55,
        });

        // Grava a string diretamente no campo avatar_url do usuário
        const userDocRef = doc(db, 'users', currentUserId);
        await updateDoc(userDocRef, { avatar_url: finalAvatarString });

        setAvatarUrl(finalAvatarString);
        await refreshUser();
        Alert.alert("Sucesso", "Sua foto de perfil foi atualizada!");

      } catch (error) {
        Alert.alert("Erro", "Falha ao processar e salvar sua nova foto de perfil.");
        console.log(error);
      } finally {
        setUploadingAvatar(false);
      }
    }
  };

  const renderProfileHeader = () => (
    <View style={styles.headerArea}>
      <View style={styles.avatarWrapper}>
        <LinearGradient colors={['#ba7ef4', '#4b0082']} style={styles.avatarGradient}>
          <TouchableOpacity
            style={styles.avatarInner}
            onPress={handleUpdateAvatar}
            activeOpacity={isMyProfile ? 0.7 : 1}
          >
            {uploadingAvatar ? (
              <ActivityIndicator color="#ba7ef4" style={{ flex: 1 }} />
            ) : (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
            )}

            {isMyProfile && !uploadingAvatar && (
              <View style={styles.editAvatarBadge}>
                <MaterialCommunityIcons name="camera-plus" size={14} color="#fff" />
              </View>
            )}
          </TouchableOpacity>
        </LinearGradient>
      </View>

      <Text style={styles.profileName}>{profileUser?.nome || 'Usuário'}</Text>
      <Text style={styles.profileHandle}>@{profileUser?.username || 'user'}</Text>

      <Text style={styles.bioDisplay}>
        {bio || (isMyProfile ? "Adicione uma descrição sobre seu estilo..." : "")}
      </Text>

      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statNum}>{stats.posts}</Text>
          <Text style={styles.statLab}>LOOKS</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNum}>{stats.followers}</Text>
          <Text style={styles.statLab}>SEGUIDORES</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNum}>{stats.following}</Text>
          <Text style={styles.statLab}>SEGUINDO</Text>
        </View>
      </View>

      {isMyProfile ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity style={styles.editActionBtn} onPress={() => { setEditBioText(bio); setIsEditing(true); }}>
            <MaterialCommunityIcons name="pencil-outline" size={16} color="#ddb7ff" />
            <Text style={styles.editActionText}>Editar Perfil</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.editActionBtn} onPress={() => setIsChangingPassword(true)}>
            <MaterialCommunityIcons name="lock-outline" size={16} color="#ddb7ff" />
            <Text style={styles.editActionText}>Alterar Senha</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          style={isFollowingProfile ? styles.followingActionBtn : styles.followActionBtn}
          onPress={handleToggleFollow}
          disabled={followLoading}
        >
          {followLoading ? (
            <ActivityIndicator color={isFollowingProfile ? '#ddb7ff' : '#160d22'} size="small" />
          ) : (
            <>
              <MaterialCommunityIcons
                name={isFollowingProfile ? 'account-check-outline' : 'account-plus-outline'}
                size={16}
                color={isFollowingProfile ? '#ddb7ff' : '#160d22'}
              />
              <Text style={isFollowingProfile ? styles.followingActionText : styles.followActionText}>
                {isFollowingProfile ? 'Seguindo' : 'Seguir'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      )}

      <View style={styles.sectionDivider}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>VITRINE PESSOAL</Text>
        <View style={styles.dividerLine} />
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.responsiveContainer}>
        <StatusBar barStyle="light-content" />

        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
            <MaterialCommunityIcons name="chevron-left" size={30} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.topLogo}>DressCode</Text>
          <View style={{ width: 30 }} />
        </View>

        {loading ? (
          <ActivityIndicator size="large" color="#ba7ef4" style={{ flex: 1 }} />
        ) : (
          <View style={styles.profileBody}>
            <View style={styles.fixedProfileHeader}>
              {renderProfileHeader()}
            </View>

            <FlatList
              style={styles.gridList}
              data={userPosts}
              numColumns={2}
              keyExtractor={(item) => item.id}
              ListEmptyComponent={
                <View style={styles.emptyState}>
                  <MaterialCommunityIcons name="hanger" size={40} color="#443a52" />
                  <Text style={styles.emptyStateText}>
                    {isMyProfile ? 'Você ainda não publicou nenhum look.' : 'Nenhum look publicado ainda.'}
                  </Text>
                </View>
              }
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={handlePullToRefresh} tintColor="#ba7ef4" />
              }
              contentContainerStyle={styles.listContent}
              columnWrapperStyle={styles.columnStyle}
              renderItem={({ item, index }) => (
                <TouchableOpacity
                  style={[styles.postCard, { marginTop: index % 2 !== 0 ? 30 : 0 }]}
                  onPress={() => navigation.navigate('Vitrine', { initialPost: item })}
                >
                  <Image source={{ uri: item.imageuri }} style={styles.gridImg} resizeMode="cover" />
                  <LinearGradient colors={['transparent', 'rgba(0,0,0,0.7)']} style={styles.postOverlay}>
                    <Text style={styles.postTag}>#Style</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}
            />
          </View>
        )}

        {/* BOTTOM NAV */}
        <View style={styles.bottomNavContainer}>
          <View style={styles.bottomNav}>
            <TouchableOpacity onPress={() => navigation.navigate('Vitrine')}>
              <MaterialCommunityIcons name="view-grid-outline" size={26} color="#ffffff60" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate('Search')} >
              <MaterialCommunityIcons name="magnify" size={26} color="#ffffff60" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.centerAddBtn}
              onPress={() => navigation.navigate('CreatePost', { user: currentUser })}
            >
              <LinearGradient colors={['#ba7ef4', '#4b0082']} style={styles.addBtnGradient}>
                <MaterialCommunityIcons name="plus" size={32} color="#fff" />
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate('Closet')}>
              <MaterialCommunityIcons name="hanger" size={26} color="#ffffff60" />
            </TouchableOpacity>
            <TouchableOpacity>
              <MaterialCommunityIcons name="account" size={26} color="#ddb7ff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* MODAL EDIÇÃO DE BIO */}
        <Modal visible={isEditing} animationType="fade" transparent>
          <View style={styles.modalOverlay}>
            <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalWrapper}>
              <View style={styles.modalContent}>
                <Text style={styles.modalHeader}>Editar Bio</Text>
                <View style={styles.inputBox}>
                  <TextInput
                    style={styles.textInput}
                    multiline
                    maxLength={150}
                    placeholder="Sua bio..."
                    placeholderTextColor="#978d9d"
                    value={editBioText}
                    onChangeText={setEditBioText}
                  />
                </View>
                <View style={styles.modalButtons}>
                  <TouchableOpacity onPress={() => setIsEditing(false)}>
                    <Text style={styles.btnCancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnSave} onPress={handleSaveBio}>
                    <Text style={styles.btnSaveText}>Salvar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>

        {/* MODAL ALTERAR SENHA */}
        <Modal visible={isChangingPassword} animationType="fade" transparent>
          <View style={styles.modalOverlay}>
            <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalWrapper}>
              <View style={styles.modalContent}>
                <Text style={styles.modalHeader}>Alterar Senha</Text>

                <View style={[styles.passwordBox, { marginBottom: 15 }]}>
                  <TextInput
                    style={styles.passwordInput}
                    secureTextEntry
                    placeholder="Nova senha (min. 6 caracteres)"
                    placeholderTextColor="#978d9d"
                    value={newPassword}
                    onChangeText={setNewPassword}
                  />
                </View>

                <View style={styles.passwordBox}>
                  <TextInput
                    style={styles.passwordInput}
                    secureTextEntry
                    placeholder="Confirme a nova senha"
                    placeholderTextColor="#978d9d"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    returnKeyType="done"
                    onSubmitEditing={handleUpdatePassword}
                  />
                </View>

                <View style={styles.modalButtons}>
                  <TouchableOpacity onPress={() => { setIsChangingPassword(false); setNewPassword(''); setConfirmPassword(''); }} disabled={passwordLoading}>
                    <Text style={styles.btnCancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnSave} onPress={handleUpdatePassword} disabled={passwordLoading}>
                    {passwordLoading ? (
                      <ActivityIndicator color="#160d22" size="small" />
                    ) : (
                      <Text style={styles.btnSaveText}>Salvar</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a050f', alignItems: 'center', justifyContent: 'center' },
  responsiveContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#131313',
    position: 'relative',
    overflow: 'hidden',
  },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15, height: 60, width: '100%' },
  profileBody: { flex: 1, width: '100%' },
  fixedProfileHeader: {
    backgroundColor: '#131313',
    zIndex: 2,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  gridList: { flex: 1 },
  topLogo: { color: '#ddb7ff', fontSize: 20, fontStyle: 'italic' },
  headerArea: { alignItems: 'center', paddingVertical: 20 },
  avatarWrapper: { marginBottom: 15 },
  avatarGradient: { width: 120, height: 120, borderRadius: 60, justifyContent: 'center', alignItems: 'center' },
  avatarInner: { width: 114, height: 114, borderRadius: 57, borderWidth: 3, borderColor: '#131313', overflow: 'hidden', backgroundColor: '#160d22', justifyContent: 'center' },
  avatarImg: { width: '100%', height: '100%' },
  editAvatarBadge: { position: 'absolute', bottom: 5, right: 35, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 10, padding: 4 },
  profileName: { color: '#e5e2e1', fontSize: 24, fontWeight: 'bold' },
  profileHandle: { color: '#ba7ef4', fontSize: 14, letterSpacing: 1, marginBottom: 10 },
  bioDisplay: { color: '#978d9d', textAlign: 'center', fontSize: 14, paddingHorizontal: 40, lineHeight: 20 },
  statsContainer: { flexDirection: 'row', width: '100%', justifyContent: 'space-evenly', marginVertical: 25 },
  statItem: { alignItems: 'center' },
  statNum: { color: '#e5e2e1', fontSize: 20, fontWeight: 'bold' },
  statLab: { color: '#978d9d', fontSize: 10, letterSpacing: 2, marginTop: 4 },
  editActionBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#160d22', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 25, borderWidth: 1, borderColor: 'rgba(221,183,255,0.2)' },
  editActionText: { color: '#e5e2e1', fontSize: 12, fontWeight: 'bold', marginLeft: 8 },
  followActionBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#ba7ef4', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 25, minWidth: 110, justifyContent: 'center' },
  followActionText: { color: '#160d22', fontSize: 12, fontWeight: 'bold', marginLeft: 8 },
  followingActionBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#160d22', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 25, borderWidth: 1, borderColor: 'rgba(221,183,255,0.3)', minWidth: 110, justifyContent: 'center' },
  followingActionText: { color: '#ddb7ff', fontSize: 12, fontWeight: 'bold', marginLeft: 8 },
  emptyState: { alignItems: 'center', paddingVertical: 50, paddingHorizontal: 40 },
  emptyStateText: { color: '#978d9d', fontSize: 13, marginTop: 10, textAlign: 'center' },
  sectionDivider: { flexDirection: 'row', alignItems: 'center', width: '100%', paddingHorizontal: 20, marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.1)' },
  dividerText: { color: '#978d9d', fontSize: 10, letterSpacing: 3, marginHorizontal: 15 },
  listContent: { paddingBottom: 120 },
  columnStyle: { paddingHorizontal: 15, justifyContent: 'space-between' },
  postCard: { width: COLUMN_WIDTH, borderRadius: 15, overflow: 'hidden', backgroundColor: '#160d22' },
  gridImg: { width: '100%', height: 260, resizeMode: 'cover' },
  postOverlay: { position: 'absolute', bottom: 0, width: '100%', padding: 10 },
  postTag: { color: '#ddb7ff', fontSize: 10, fontWeight: 'bold' },
  bottomNavContainer: { position: 'absolute', bottom: 25, width: '100%', alignItems: 'center' },
  bottomNav: { flexDirection: 'row', width: '92%', height: 70, backgroundColor: 'rgba(22, 13, 34, 0.95)', borderRadius: 35, alignItems: 'center', justifyContent: 'space-around', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  centerAddBtn: { marginTop: -35 },
  addBtnGradient: { width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: '#131313' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalWrapper: { width: '100%', maxWidth: 420 },
  modalContent: { backgroundColor: '#160d22', borderRadius: 20, padding: 25, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  modalHeader: { color: '#e5e2e1', fontSize: 20, fontWeight: 'bold', marginBottom: 20 },
  inputBox: { backgroundColor: '#160d22', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  textInput: { color: '#e5e2e1', fontSize: 16, minHeight: 80, textAlignVertical: 'top', outlineStyle: 'none' },
  passwordBox: { backgroundColor: '#160d22', borderRadius: 12, paddingHorizontal: 14, height: 50, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  passwordInput: { color: '#e5e2e1', fontSize: 16, height: '100%', paddingVertical: 0, outlineStyle: 'none', backgroundColor: 'transparent' },
  modalButtons: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: 25, gap: 25 },
  btnCancelText: { color: '#978d9d', fontWeight: 'bold' },
  btnSave: { backgroundColor: '#ba7ef4', paddingHorizontal: 25, paddingVertical: 12, borderRadius: 12 },
  btnSaveText: { color: '#160d22', fontWeight: 'bold' }
});