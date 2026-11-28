import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, Image, useWindowDimensions,
  TouchableOpacity, ActivityIndicator, Modal, TextInput, Platform, StatusBar, SafeAreaView,
  KeyboardAvoidingView, Alert, RefreshControl, ScrollView, Pressable
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { encodeUriToBase64DataUrl } from '../utils/imageHelper';
import { db } from '../database/firebase';
import {
  doc, getDoc, updateDoc, collection, getDocs, query, where, orderBy
} from 'firebase/firestore';
import { toggleFollow, deletePost } from '../services/postService';
import { useAuth } from '../contexts/AuthContext';
import BottomNav from '../components/BottomNav';

export default function ProfileScreen({ route, navigation }) {
  const { user: authUser, refreshUser, signOut } = useAuth();
  const { width: windowWidth } = useWindowDimensions();
  const appWidth = Math.min(windowWidth, 480);
  const columnWidth = (appWidth - 42) / 2;

  const currentUser = route?.params?.currentUser || authUser;
  const profileUser = route?.params?.profileUser || authUser;
  const currentUserId = currentUser?.uid || currentUser?.id || authUser?.uid || authUser?.id;
  const profileUserId = profileUser?.uid || profileUser?.id || currentUserId;
  const isMyProfile = !!profileUserId && profileUserId === currentUserId;

  const listRef = useRef(null);

  const [profileInfo, setProfileInfo] = useState(profileUser || {});
  const [userPosts, setUserPosts] = useState([]);
  const [stats, setStats] = useState({ posts: 0, followers: 0, following: 0 });
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(profileUser?.avatar_url || '');

  const [loading, setLoading] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [editBioText, setEditBioText] = useState('');

  const [isFollowingProfile, setIsFollowingProfile] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  // Alteração de senha
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Modal de detalhe de post na grade
  const [selectedPost, setSelectedPost] = useState(null);

  // Modal de lista de Seguidores / Seguindo
  const [followListModal, setFollowListModal] = useState({ visible: false, title: '', users: [], loading: false });

  const fetchProfileData = async (isRefresh = false) => {
    if (!profileUserId) {
      setLoading(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const userDocRef = doc(db, 'users', profileUserId);
      const userSnap = await getDoc(userDocRef);

      if (userSnap.exists()) {
        const userData = userSnap.data();
        setProfileInfo({ id: profileUserId, ...userData });
        setBio(userData.bio || '');
        setAvatarUrl(userData.avatar_url || '');
      } else {
        setProfileInfo(profileUser || {});
        setAvatarUrl(profileUser?.avatar_url || '');
      }

      const postsRef = collection(db, 'posts');
      const postsQuery = query(
        postsRef,
        where('userid', '==', profileUserId),
        orderBy('createdAt', 'desc')
      );
      const postsSnapshot = await getDocs(postsQuery);

      const postsList = [];
      postsSnapshot.forEach((d) => {
        postsList.push({ id: d.id, ...d.data() });
      });
      setUserPosts(postsList);

      const [followersSnapshot, followingSnapshot] = await Promise.all([
        getDocs(query(collection(db, 'followers'), where('targetId', '==', profileUserId))),
        getDocs(query(collection(db, 'followers'), where('followerId', '==', profileUserId))),
      ]);

      setStats({
        posts: postsList.length,
        followers: followersSnapshot.size,
        following: followingSnapshot.size,
      });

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
      console.error('Erro ao carregar perfil:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchProfileData();
  }, [profileUserId]);

  const handlePullToRefresh = () => fetchProfileData(true);

  const openFollowList = async (type) => {
    const title = type === 'followers' ? 'Seguidores' : 'Seguindo';
    setFollowListModal({ visible: true, title, users: [], loading: true });

    try {
      const fieldToMatch = type === 'followers' ? 'targetId' : 'followerId';
      const userIdField = type === 'followers' ? 'followerId' : 'targetId';

      const snap = await getDocs(query(collection(db, 'followers'), where(fieldToMatch, '==', profileUserId)));
      const ids = [...new Set(snap.docs.map((d) => d.data()[userIdField]).filter(Boolean))];

      const usersData = await Promise.all(
        ids.map(async (uid) => {
          try {
            const uSnap = await getDoc(doc(db, 'users', uid));
            if (uSnap.exists()) return { id: uid, ...uSnap.data() };
          } catch (_) {}
          return null;
        })
      );

      setFollowListModal({
        visible: true,
        title,
        users: usersData.filter(Boolean),
        loading: false,
      });
    } catch (e) {
      setFollowListModal({ visible: true, title, users: [], loading: false });
    }
  };

  const handleToggleFollow = async () => {
    if (isMyProfile || !currentUserId || followLoading) return;

    setFollowLoading(true);
    const wasFollowing = isFollowingProfile;

    setIsFollowingProfile(!wasFollowing);
    setStats((prev) => ({ ...prev, followers: Math.max(0, prev.followers + (wasFollowing ? -1 : 1)) }));

    const success = await toggleFollow(currentUserId, profileUserId);

    if (!success) {
      setIsFollowingProfile(wasFollowing);
      setStats((prev) => ({ ...prev, followers: prev.followers + (wasFollowing ? 1 : -1) }));
      Alert.alert('Erro', 'Não foi possível atualizar o status de seguidor.');
    }
    setFollowLoading(false);
  };

  const handleSaveBio = async () => {
    try {
      const userDocRef = doc(db, 'users', profileUserId);
      await updateDoc(userDocRef, { bio: editBioText.trim() });
      setBio(editBioText.trim());
      setIsEditing(false);
    } catch (error) {
      Alert.alert('Erro', 'Não foi possível salvar a bio.');
    }
  };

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
      if (error.code === 'auth/requires-recent-login') {
        Alert.alert(
          'Reautenticação necessária',
          'Por segurança, saia da conta e entre novamente antes de alterar a senha.'
        );
      } else {
        Alert.alert('Erro', 'Não foi possível alterar a senha. Tente novamente.');
      }
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleUpdateAvatar = async () => {
    if (!isMyProfile) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.3,
    });

    if (!result.canceled) {
      setUploadingAvatar(true);
      try {
        const localUri = result.assets[0].uri;
        const finalAvatarString = await encodeUriToBase64DataUrl(localUri, {
          maxDimension: 380,
          quality: 0.55,
        });

        const userDocRef = doc(db, 'users', currentUserId);
        await updateDoc(userDocRef, { avatar_url: finalAvatarString });

        setAvatarUrl(finalAvatarString);
        await refreshUser?.();
        Alert.alert('Sucesso', 'Sua foto de perfil foi atualizada!');
      } catch (error) {
        Alert.alert('Erro', 'Falha ao salvar sua nova foto de perfil.');
      } finally {
        setUploadingAvatar(false);
      }
    }
  };

  const handleDeletePost = (post) => {
    Alert.alert('Excluir Look', 'Deseja remover este look do seu perfil e da Vitrine?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          const ok = await deletePost(post.id);
          if (ok) {
            setSelectedPost(null);
            setUserPosts((prev) => prev.filter((p) => p.id !== post.id));
            setStats((prev) => ({ ...prev, posts: Math.max(0, prev.posts - 1) }));
          } else {
            Alert.alert('Erro', 'Não foi possível excluir o look.');
          }
        },
      },
    ]);
  };

  const displayName = profileInfo?.nome || profileUser?.nome || 'Usuário';
  const displayUsername = profileInfo?.username || profileUser?.username || 'user';

  const renderProfileHeader = () => (
    <View style={styles.headerArea}>
      <View style={styles.avatarWrapper}>
        <LinearGradient colors={['#ba7ef4', '#4b0082']} style={styles.avatarGradient}>
          <TouchableOpacity
            style={styles.avatarInner}
            onPress={handleUpdateAvatar}
            activeOpacity={isMyProfile ? 0.75 : 1}
          >
            {uploadingAvatar ? (
              <ActivityIndicator color="#ba7ef4" style={{ flex: 1 }} />
            ) : avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarFallback}>
                <MaterialCommunityIcons name="account" size={50} color="#ba7ef4" />
              </View>
            )}

            {isMyProfile && !uploadingAvatar && (
              <View style={styles.editAvatarBadge}>
                <MaterialCommunityIcons name="camera-plus" size={14} color="#fff" />
              </View>
            )}
          </TouchableOpacity>
        </LinearGradient>
      </View>

      <Text style={styles.profileName}>{displayName}</Text>
      <Text style={styles.profileHandle}>@{displayUsername}</Text>

      {bio || isMyProfile ? (
        <TouchableOpacity
          disabled={!isMyProfile}
          onPress={() => {
            setEditBioText(bio);
            setIsEditing(true);
          }}
        >
          <Text style={[styles.bioDisplay, !bio && styles.bioPlaceholder]}>
            {bio || 'Toque para adicionar uma bio sobre seu estilo...'}
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statNum}>{stats.posts}</Text>
          <Text style={styles.statLab}>LOOKS</Text>
        </View>
        <TouchableOpacity style={styles.statItem} onPress={() => openFollowList('followers')}>
          <Text style={styles.statNum}>{stats.followers}</Text>
          <Text style={styles.statLab}>SEGUIDORES</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.statItem} onPress={() => openFollowList('following')}>
          <Text style={styles.statNum}>{stats.following}</Text>
          <Text style={styles.statLab}>SEGUINDO</Text>
        </TouchableOpacity>
      </View>

      {isMyProfile ? (
        <View style={styles.myActionsRow}>
          <TouchableOpacity
            style={styles.editActionBtn}
            onPress={() => {
              setEditBioText(bio);
              setIsEditing(true);
            }}
          >
            <MaterialCommunityIcons name="pencil-outline" size={16} color="#ddb7ff" />
            <Text style={styles.editActionText}>Editar Bio</Text>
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

        {/* TOP BAR INTELIGENTE */}
        <View style={styles.topBar}>
          {!isMyProfile ? (
            <TouchableOpacity
              onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Vitrine'))}
              style={styles.iconBtn}
            >
              <MaterialCommunityIcons name="chevron-left" size={28} color="#ddb7ff" />
            </TouchableOpacity>
          ) : authUser?.role === 'admin' ? (
            <TouchableOpacity onPress={() => navigation.navigate('Admin')} style={styles.iconBtn}>
              <MaterialCommunityIcons name="shield-crown-outline" size={22} color="#ddb7ff" />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 32 }} />
          )}

          <Text style={styles.topLogo}>@{displayUsername}</Text>

          {isMyProfile ? (
            <TouchableOpacity onPress={signOut} style={styles.iconBtn} accessibilityLabel="Sair da conta">
              <MaterialCommunityIcons name="logout" size={22} color="#978d9d" />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 32 }} />
          )}
        </View>

        {loading ? (
          <ActivityIndicator size="large" color="#ba7ef4" style={{ flex: 1 }} />
        ) : (
          <FlatList
            ref={listRef}
            style={styles.gridList}
            data={userPosts}
            numColumns={2}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={renderProfileHeader}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="hanger" size={44} color="#443a52" />
                <Text style={styles.emptyStateText}>
                  {isMyProfile
                    ? 'Você ainda não publicou nenhum look.\nToque no botão + para estrear sua vitrine!'
                    : 'Este perfil ainda não publicou nenhum look.'}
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
                style={[styles.postCard, { width: columnWidth, marginTop: index % 2 !== 0 ? 22 : 0 }]}
                onPress={() => setSelectedPost(item)}
                activeOpacity={0.88}
              >
                <Image source={{ uri: item.imageuri }} style={styles.gridImg} resizeMode="cover" />
                <LinearGradient colors={['transparent', 'rgba(10,5,15,0.85)']} style={styles.postOverlay}>
                  <View style={styles.postOverlayStats}>
                    <MaterialCommunityIcons name="heart" size={13} color="#ddb7ff" />
                    <Text style={styles.postOverlayCount}>{item.likes_count || 0}</Text>
                  </View>
                  {item.marcas ? (
                    <Text style={styles.postTag} numberOfLines={1}>{item.marcas}</Text>
                  ) : null}
                </LinearGradient>
              </TouchableOpacity>
            )}
          />
        )}

        {/* BARRA DE NAVEGAÇÃO PADRONIZADA (TAMANHO VITRINE) */}
        <BottomNav
          activeTab={isMyProfile ? 'Profile' : null}
          onReselect={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
        />

        {/* MODAL DETALHE DO POST */}
        <Modal visible={!!selectedPost} animationType="fade" transparent onRequestClose={() => setSelectedPost(null)}>
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setSelectedPost(null)} />
            {selectedPost && (
              <View style={styles.postDetailModal}>
                <View style={styles.postDetailHeader}>
                  <Text style={styles.postDetailUser}>@{displayUsername}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    {isMyProfile && (
                      <TouchableOpacity onPress={() => handleDeletePost(selectedPost)} style={{ padding: 4 }}>
                        <MaterialCommunityIcons name="trash-can-outline" size={22} color="#ff6b81" />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => setSelectedPost(null)} style={{ padding: 4 }}>
                      <MaterialCommunityIcons name="close" size={24} color="#ddb7ff" />
                    </TouchableOpacity>
                  </View>
                </View>

                <ScrollView showsVerticalScrollIndicator={false}>
                  <Image source={{ uri: selectedPost.imageuri }} style={styles.postDetailImg} resizeMode="cover" />
                  <View style={styles.postDetailBody}>
                    <View style={styles.postDetailLikes}>
                      <MaterialCommunityIcons name="heart" size={20} color="#ddb7ff" />
                      <Text style={styles.postDetailLikesText}>{selectedPost.likes_count || 0} curtidas</Text>
                      <MaterialCommunityIcons name="chat-outline" size={19} color="#978d9d" style={{ marginLeft: 12 }} />
                      <Text style={styles.postDetailLikesText}>{selectedPost.comments_count || 0}</Text>
                    </View>
                    {selectedPost.legenda ? (
                      <Text style={styles.postDetailCaption}>{selectedPost.legenda}</Text>
                    ) : null}
                    {selectedPost.marcas ? (
                      <View style={styles.postDetailChip}>
                        <MaterialCommunityIcons name="tag-outline" size={13} color="#ba7ef4" />
                        <Text style={styles.postDetailChipText}>{selectedPost.marcas}</Text>
                      </View>
                    ) : null}
                  </View>
                </ScrollView>
              </View>
            )}
          </View>
        </Modal>

        {/* MODAL SEGUIDORES / SEGUINDO */}
        <Modal
          visible={followListModal.visible}
          animationType="fade"
          transparent
          onRequestClose={() => setFollowListModal((prev) => ({ ...prev, visible: false }))}
        >
          <View style={styles.modalOverlay}>
            <Pressable
              style={StyleSheet.absoluteFillObject}
              onPress={() => setFollowListModal((prev) => ({ ...prev, visible: false }))}
            />
            <View style={[styles.modalContent, { width: '100%', maxWidth: 420, maxHeight: '70%' }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <Text style={[styles.modalHeader, { marginBottom: 0 }]}>{followListModal.title}</Text>
                <TouchableOpacity onPress={() => setFollowListModal((prev) => ({ ...prev, visible: false }))}>
                  <MaterialCommunityIcons name="close" size={24} color="#ddb7ff" />
                </TouchableOpacity>
              </View>

              {followListModal.loading ? (
                <ActivityIndicator color="#ba7ef4" style={{ marginVertical: 30 }} />
              ) : followListModal.users.length === 0 ? (
                <Text style={{ color: '#978d9d', textAlign: 'center', marginVertical: 24 }}>
                  Nenhum perfil encontrado.
                </Text>
              ) : (
                <FlatList
                  data={followListModal.users}
                  keyExtractor={(u) => u.id}
                  renderItem={({ item: u }) => (
                    <TouchableOpacity
                      style={styles.followUserRow}
                      onPress={() => {
                        setFollowListModal((prev) => ({ ...prev, visible: false }));
                        navigation.navigate('Profile', { profileUser: u, currentUser: authUser });
                      }}
                    >
                      <View style={styles.followUserAvatar}>
                        {u.avatar_url ? (
                          <Image source={{ uri: u.avatar_url }} style={{ width: '100%', height: '100%' }} />
                        ) : (
                          <MaterialCommunityIcons name="account" size={20} color="#ba7ef4" />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#e5e2e1', fontWeight: 'bold', fontSize: 14 }}>@{u.username}</Text>
                        <Text style={{ color: '#978d9d', fontSize: 12 }}>{u.nome}</Text>
                      </View>
                      <MaterialCommunityIcons name="chevron-right" size={20} color="#978d9d" />
                    </TouchableOpacity>
                  )}
                />
              )}
            </View>
          </View>
        </Modal>

        {/* MODAL EDIÇÃO DE BIO */}
        <Modal visible={isEditing} animationType="fade" transparent>
          <View style={styles.modalOverlay}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalWrapper}>
              <View style={styles.modalContent}>
                <Text style={styles.modalHeader}>Editar Bio</Text>
                <View style={styles.inputBox}>
                  <TextInput
                    style={styles.textInput}
                    multiline
                    maxLength={150}
                    placeholder="Conte sobre seu estilo..."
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
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalWrapper}>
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
                  <TouchableOpacity
                    onPress={() => {
                      setIsChangingPassword(false);
                      setNewPassword('');
                      setConfirmPassword('');
                    }}
                    disabled={passwordLoading}
                  >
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
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'web' ? 14 : (Platform.OS === 'ios' ? 10 : 32),
    paddingBottom: 12,
    width: '100%',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    backgroundColor: '#131313',
  },
  iconBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  topLogo: { color: '#e5e2e1', fontSize: 16, fontWeight: '700', letterSpacing: 0.4 },
  gridList: { flex: 1, width: '100%' },
  headerArea: { alignItems: 'center', paddingTop: 22, paddingBottom: 6 },
  avatarWrapper: { marginBottom: 14 },
  avatarGradient: { width: 108, height: 108, borderRadius: 54, justifyContent: 'center', alignItems: 'center' },
  avatarInner: {
    width: 102,
    height: 102,
    borderRadius: 51,
    borderWidth: 3,
    borderColor: '#131313',
    overflow: 'hidden',
    backgroundColor: '#160d22',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarFallback: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center', backgroundColor: '#160d22' },
  editAvatarBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: 'rgba(22, 13, 34, 0.9)',
    borderRadius: 12,
    padding: 5,
    borderWidth: 1,
    borderColor: 'rgba(221,183,255,0.35)',
  },
  profileName: { color: '#e5e2e1', fontSize: 22, fontWeight: 'bold' },
  profileHandle: { color: '#ba7ef4', fontSize: 14, letterSpacing: 0.6, marginTop: 2, marginBottom: 10 },
  bioDisplay: { color: '#c8c0ce', textAlign: 'center', fontSize: 14, paddingHorizontal: 32, lineHeight: 20 },
  bioPlaceholder: { color: '#786e80', fontStyle: 'italic' },
  statsContainer: {
    flexDirection: 'row',
    width: '88%',
    justifyContent: 'space-around',
    marginVertical: 20,
    paddingVertical: 14,
    backgroundColor: '#160d22',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(221,183,255,0.08)',
  },
  statItem: { alignItems: 'center', paddingHorizontal: 10 },
  statNum: { color: '#e5e2e1', fontSize: 19, fontWeight: 'bold' },
  statLab: { color: '#978d9d', fontSize: 10, letterSpacing: 1.8, marginTop: 4 },
  myActionsRow: { flexDirection: 'row', gap: 10 },
  editActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#160d22',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(221,183,255,0.2)',
    cursor: 'pointer',
  },
  editActionText: { color: '#e5e2e1', fontSize: 12, fontWeight: 'bold', marginLeft: 8 },
  followActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ba7ef4',
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 25,
    minWidth: 120,
    justifyContent: 'center',
    cursor: 'pointer',
  },
  followActionText: { color: '#160d22', fontSize: 13, fontWeight: 'bold', marginLeft: 8 },
  followingActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#160d22',
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(221,183,255,0.35)',
    minWidth: 120,
    justifyContent: 'center',
    cursor: 'pointer',
  },
  followingActionText: { color: '#ddb7ff', fontSize: 13, fontWeight: 'bold', marginLeft: 8 },
  emptyState: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 40 },
  emptyStateText: { color: '#978d9d', fontSize: 13, marginTop: 12, textAlign: 'center', lineHeight: 20 },
  sectionDivider: { flexDirection: 'row', alignItems: 'center', width: '100%', paddingHorizontal: 20, marginTop: 22, marginBottom: 14 },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.08)' },
  dividerText: { color: '#978d9d', fontSize: 10, letterSpacing: 3, marginHorizontal: 15 },
  listContent: { paddingBottom: 115 },
  columnStyle: { paddingHorizontal: 15, justifyContent: 'space-between', marginBottom: 14 },
  postCard: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#160d22',
    borderWidth: 1,
    borderColor: 'rgba(221,183,255,0.08)',
    cursor: 'pointer',
  },
  gridImg: { width: '100%', height: 240 },
  postOverlay: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  postOverlayStats: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  postOverlayCount: { color: '#e5e2e1', fontSize: 11, fontWeight: '700' },
  postTag: { color: '#ddb7ff', fontSize: 10, fontWeight: 'bold', maxWidth: '65%' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.82)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalWrapper: { width: '100%', maxWidth: 420 },
  modalContent: { backgroundColor: '#160d22', borderRadius: 20, padding: 24, borderWidth: 1, borderColor: 'rgba(221,183,255,0.14)' },
  modalHeader: { color: '#e5e2e1', fontSize: 19, fontWeight: 'bold', marginBottom: 18 },
  inputBox: { backgroundColor: '#131313', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  textInput: { color: '#e5e2e1', fontSize: 16, minHeight: 80, textAlignVertical: 'top', outlineStyle: 'none' },
  passwordBox: { backgroundColor: '#160d22', borderRadius: 12, paddingHorizontal: 14, height: 50, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  passwordInput: { color: '#e5e2e1', fontSize: 16, height: '100%', paddingVertical: 0, outlineStyle: 'none', backgroundColor: 'transparent' },
  modalButtons: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: 22, gap: 22 },
  btnCancelText: { color: '#978d9d', fontWeight: 'bold' },
  btnSave: { backgroundColor: '#ba7ef4', paddingHorizontal: 24, paddingVertical: 11, borderRadius: 12 },
  btnSaveText: { color: '#160d22', fontWeight: 'bold' },
  postDetailModal: {
    width: '100%',
    maxWidth: 430,
    maxHeight: '86%',
    backgroundColor: '#160d22',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(221,183,255,0.15)',
  },
  postDetailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  postDetailUser: { color: '#e5e2e1', fontWeight: 'bold', fontSize: 15 },
  postDetailImg: { width: '100%', height: 380, backgroundColor: '#131313' },
  postDetailBody: { padding: 16 },
  postDetailLikes: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  postDetailLikesText: { color: '#e5e2e1', fontSize: 13, fontWeight: '600' },
  postDetailCaption: { color: '#c8c0ce', fontSize: 14, lineHeight: 20, marginBottom: 10 },
  postDetailChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(186,126,244,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 6,
  },
  postDetailChipText: { color: '#ddb7ff', fontSize: 12, fontWeight: '700' },
  followUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    gap: 12,
    cursor: 'pointer',
  },
  followUserAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: '#ba7ef4',
    overflow: 'hidden',
    backgroundColor: '#131313',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
