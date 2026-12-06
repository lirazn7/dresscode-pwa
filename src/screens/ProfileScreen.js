import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Animated, Easing,
  View, Text, StyleSheet, FlatList, Image, useWindowDimensions,
  TouchableOpacity, ActivityIndicator, Modal, TextInput, Platform, StatusBar, SafeAreaView,
  KeyboardAvoidingView, Alert, RefreshControl, ScrollView, Pressable, Linking, Share
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { encodeUriToBase64DataUrl } from '../utils/imageHelper';
import { db } from '../database/firebase';
import {
  doc, getDoc, updateDoc, collection, getDocs, query, where, orderBy
} from 'firebase/firestore';
import { toggleFollow, deletePost } from '../services/postService';
import { sanitizeUsernameInput, saveUserProfileChanges } from '../services/userService';
import { useAuth } from '../contexts/AuthContext';
import BottomNav from '../components/BottomNav';
import { useTheme } from '../themeContext';
import CommentsModal from '../components/CommentsModal';
import Skeleton from '../components/Skeleton';
import { useReducedMotion, motionTokens } from '../motion';


const ENTER_DURATION = 250;

// Entrada padrão dos modais/sheets: conteúdo sobe 24→0 com fade (250ms) e
// backdrop faz fade (200ms). Saída instantânea (o Modal fecha direto).
// Sem animação com reduced motion.
function useModalEnter(visible) {
  const reducedMotion = useReducedMotion();
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;
  const contentTranslateY = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    if (!visible) {
      backdropOpacity.setValue(0);
      contentOpacity.setValue(0);
      contentTranslateY.setValue(24);
      return;
    }
    if (reducedMotion) {
      backdropOpacity.setValue(1);
      contentOpacity.setValue(1);
      contentTranslateY.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: motionTokens.durations.fade,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: ENTER_DURATION,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(contentTranslateY, {
        toValue: 0,
        duration: ENTER_DURATION,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, reducedMotion, backdropOpacity, contentOpacity, contentTranslateY]);

  return {
    backdropOpacity,
    contentStyle: {
      opacity: contentOpacity,
      transform: [{ translateY: contentTranslateY }],
    },
  };
}

const AnimatedKeyboardAvoidingView = Animated.createAnimatedComponent(KeyboardAvoidingView);

const STYLE_OPTIONS = [
  'Streetwear',
  'Minimalista',
  'Casual Chic',
  'Alfaiataria',
  'Vintage',
  'Athleisure',
  'Y2K',
  'All Black',
];

// Data do look no formato curto, quando o post tem createdAt
// (Timestamp do Firestore, Date ou número). Retorna '' se não houver.
const formatPostDate = (createdAt) => {
  try {
    let d = null;
    if (!createdAt) return '';
    if (typeof createdAt.toDate === 'function') d = createdAt.toDate();
    else if (createdAt.seconds) d = new Date(createdAt.seconds * 1000);
    else d = new Date(createdAt);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch (_) { return ''; }
};

export default function ProfileScreen({ route, navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { user: authUser, refreshUser, updateUserSession } = useAuth();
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
  const [avatarUrl, setAvatarUrl] = useState(profileUser?.avatar_url || '');

  const [loading, setLoading] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Modal Completo: Editar Perfil Público
  const [isEditing, setIsEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editNome, setEditNome] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editEstilo, setEditEstilo] = useState('');
  const [editLocalizacao, setEditLocalizacao] = useState('');
  const [editWebsite, setEditWebsite] = useState('');

  const [isFollowingProfile, setIsFollowingProfile] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  // Modal de detalhe de post na grade
  const [selectedPost, setSelectedPost] = useState(null);
  const [commentPostId, setCommentPostId] = useState(null);

  // Modal de lista de Seguidores / Seguindo
  const [followListModal, setFollowListModal] = useState({ visible: false, title: '', users: [], loading: false });

  // Entrada animada dos 3 modais (padrão useModalEnter)
  const editEnter = useModalEnter(isEditing);
  const postEnter = useModalEnter(!!selectedPost);
  const followEnter = useModalEnter(followListModal.visible);

  const populateEditFields = (info) => {
    setEditNome(info?.nome || '');
    setEditUsername(info?.username || '');
    setEditBio(info?.bio || '');
    setEditEstilo(info?.estilo || '');
    setEditLocalizacao(info?.localizacao || '');
    setEditWebsite(info?.website || '');
  };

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
        const userData = { id: profileUserId, uid: profileUserId, ...userSnap.data() };
        setProfileInfo(userData);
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

  // Se veio de Configurações clicando em "Editar Perfil Público", abre o modal automaticamente
  useEffect(() => {
    if (isMyProfile && route?.params?.openEditProfile) {
      populateEditFields(profileInfo?.username ? profileInfo : authUser);
      setIsEditing(true);
    }
  }, [route?.params?.openEditProfile, isMyProfile]);

  const handlePullToRefresh = () => fetchProfileData(true);

  const openEditProfileModal = () => {
    populateEditFields(profileInfo);
    setIsEditing(true);
  };

  const handleSaveProfile = async () => {
    if (!isMyProfile || !currentUserId) return;
    setSavingProfile(true);
    try {
      const updatedFields = await saveUserProfileChanges(
        currentUserId,
        {
          nome: editNome,
          username: editUsername,
          bio: editBio,
          estilo: editEstilo,
          localizacao: editLocalizacao,
          website: editWebsite,
        },
        profileInfo
      );

      const nextProfile = { ...profileInfo, ...updatedFields };
      setProfileInfo(nextProfile);
      await updateUserSession?.(updatedFields);
      await refreshUser?.();

      // Atualiza username exibido nos posts locais da grade caso tenha mudado
      if (updatedFields.username) {
        setUserPosts((prev) =>
          prev.map((p) => ({ ...p, username: updatedFields.username, nome: updatedFields.nome || p.nome }))
        );
      }

      setIsEditing(false);
      Alert.alert('Perfil atualizado!', 'Suas informações de perfil foram salvas.');
    } catch (err) {
      Alert.alert('Atenção', err.message || 'Não foi possível salvar as alterações do perfil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleShareProfile = async () => {
    const handle = profileInfo?.username || authUser?.username || 'user';
    const baseUrl =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.location.origin
        : 'https://dresscode-pwa.onrender.com';
    const text = `Confira os looks de @${handle} no DressCode!`;

    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
        if (navigator.share) {
          await navigator.share({ title: `@${handle} no DressCode`, text, url: baseUrl });
          return;
        }
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(`${text} ${baseUrl}`);
          Alert.alert('Perfil copiado!', `Link de @${handle} copiado para compartilhar.`);
          return;
        }
      }
      await Share.share({ message: `${text} ${baseUrl}` });
    } catch (_) {}
  };

  const handleOpenWebsite = (rawUrl) => {
    if (!rawUrl) return;
    const formatted = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
    Linking.openURL(formatted).catch(() => {
      Alert.alert('Link inválido', 'Não foi possível abrir este endereço.');
    });
  };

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
        setProfileInfo((prev) => ({ ...prev, avatar_url: finalAvatarString }));
        await updateUserSession?.({ avatar_url: finalAvatarString });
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
  const displayBio = profileInfo?.bio || '';
  const displayEstilo = profileInfo?.showStyleBadge !== false ? profileInfo?.estilo : '';
  const displayLocal = profileInfo?.localizacao || '';
  const displayWebsite = profileInfo?.website || '';

  const renderProfileHeader = () => (
    <View style={styles.headerWrap}>
      <View style={styles.headerArea}>
      {/* Topo do perfil: foto quadrada à esquerda,
          @username + localização à direita. */}
      <View style={styles.headerTopRow}>
        <View style={styles.avatarBox}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
          ) : (
            <MaterialCommunityIcons name="account" size={40} color={theme.colors.accentText} />
          )}
        </View>
        <View style={styles.headerTopInfo}>
          <Text style={styles.headerTopHandle}>@{displayUsername}</Text>
          {displayLocal ? (
            <Text style={styles.headerTopMeta}>{displayLocal}</Text>
          ) : null}
        </View>
      </View>

      <Text style={styles.profileName}>{displayName}</Text>

      {/* PÍLULA DE ESTILO (a localização já aparece no topo do herói) */}
      {displayEstilo ? (
        <View style={styles.metaBadgesRow}>
          <View style={styles.styleBadge}>
            <MaterialCommunityIcons name="auto-fix" size={13} color={theme.colors.accentText} />
            <Text style={styles.styleBadgeText}>{displayEstilo}</Text>
          </View>
        </View>
      ) : null}

      {displayBio || isMyProfile ? (
        <TouchableOpacity disabled={!isMyProfile} onPress={openEditProfileModal}>
          <Text style={[styles.bioDisplay, !displayBio && styles.bioPlaceholder]}>
            {displayBio || 'Toque em Editar Perfil para contar sobre seu estilo...'}
          </Text>
        </TouchableOpacity>
      ) : null}

      {displayWebsite ? (
        <TouchableOpacity style={styles.websiteLinkRow} onPress={() => handleOpenWebsite(displayWebsite)}>
          <MaterialCommunityIcons name="link-variant" size={15} color={theme.colors.accentText} />
          <Text style={styles.websiteLinkText} numberOfLines={1}>
            {displayWebsite.replace(/^https?:\/\//i, '')}
          </Text>
        </TouchableOpacity>
      ) : null}

      {/* Stats como células tocáveis num cartão só — sem os links
          "Ver seguidores / Ver seguindo" embaixo. */}
      <View style={styles.statsCard}>
        <TouchableOpacity
          style={styles.statCell}
          onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
          accessibilityRole="button"
          accessibilityLabel={`${stats.posts} looks`}
        >
          <Text style={styles.statNum}>{stats.posts}</Text>
          <Text style={styles.statLab}>looks</Text>
        </TouchableOpacity>
        <View style={styles.statDivider} />
        <TouchableOpacity
          style={styles.statCell}
          onPress={() => openFollowList('followers')}
          accessibilityRole="button"
          accessibilityLabel={`${stats.followers} seguidores`}
        >
          <Text style={styles.statNum}>{stats.followers}</Text>
          <Text style={styles.statLab}>seguidores</Text>
        </TouchableOpacity>
        <View style={styles.statDivider} />
        <TouchableOpacity
          style={styles.statCell}
          onPress={() => openFollowList('following')}
          accessibilityRole="button"
          accessibilityLabel={`${stats.following} seguindo`}
        >
          <Text style={styles.statNum}>{stats.following}</Text>
          <Text style={styles.statLab}>seguindo</Text>
        </TouchableOpacity>
      </View>

      {isMyProfile ? (
        <View style={styles.myActionsRow}>
          <TouchableOpacity style={styles.editActionBtn} onPress={openEditProfileModal}>
            <MaterialCommunityIcons name="account-edit-outline" size={17} color={theme.colors.white} />
            <Text style={styles.editActionPrimaryText}>Editar Perfil</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.closetActionBtn} onPress={() => navigation.navigate('Closet')}>
            <MaterialCommunityIcons name="hanger" size={16} color={theme.colors.purpleText} />
            <Text style={styles.closetActionText}>Meu Closet</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.myActionsRow}>
          <TouchableOpacity
            style={isFollowingProfile ? styles.followingActionBtn : styles.followActionBtn}
            onPress={handleToggleFollow}
            disabled={followLoading}
          >
            {followLoading ? (
              <ActivityIndicator color={isFollowingProfile ? theme.colors.accentText : theme.colors.purpleText} size="small" />
            ) : (
              <>
                <MaterialCommunityIcons
                  name={isFollowingProfile ? 'account-check-outline' : 'account-plus-outline'}
                  size={16}
                  color={isFollowingProfile ? theme.colors.accentText : theme.colors.purpleText}
                />
                <Text style={isFollowingProfile ? styles.followingActionText : styles.followActionText}>
                  {isFollowingProfile ? 'Seguindo' : 'Seguir'}
                </Text>
              </>
            )}
          </TouchableOpacity>
          {profileInfo?.allowShare !== false && (
            <TouchableOpacity style={styles.secondaryActionBtn} onPress={handleShareProfile}>
              <MaterialCommunityIcons name="share-variant-outline" size={16} color={theme.colors.accentText} />
            </TouchableOpacity>
          )}
        </View>
      )}

      </View>
      <View style={styles.sectionDivider}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>Vitrine pessoal</Text>
        <View style={styles.dividerLine} />
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.responsiveContainer}>
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />

        {/* TOP BAR — CONFIGURAÇÕES NO LUGAR CERTO (ÍCONE ENGRENAGEM) */}
        <View style={styles.topBar}>
          {!isMyProfile ? (
            <TouchableOpacity
              onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Vitrine'))}
              style={styles.iconBtn}
            >
              <MaterialCommunityIcons name="chevron-left" size={28} color={theme.colors.purpleText} />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 34 }} />
          )}

          <Text style={styles.topLogo}>@{displayUsername}</Text>

          {isMyProfile ? (
            <TouchableOpacity
              onPress={() => navigation.navigate('Settings')}
              style={styles.settingsBtn}
              accessibilityLabel="Configurações e Conta"
            >
              <MaterialCommunityIcons name="cog-outline" size={23} color={theme.colors.purpleText} />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 34 }} />
          )}
        </View>

        {loading ? (
          <View style={styles.skeletonWrap}>
            <Skeleton width="100%" height={320} borderRadius={16} />
            {[0, 1].map((i) => (
              <View key={i} style={styles.skeletonRow}>
                <Skeleton width={96} height={96} borderRadius={8} />
                <View style={styles.skeletonTextCol}>
                  <Skeleton width="60%" height={14} />
                  <Skeleton width="40%" height={12} />
                </View>
              </View>
            ))}
          </View>
        ) : (
          <FlatList
            ref={listRef}
            style={styles.gridList}
            data={userPosts}
            numColumns={1}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={renderProfileHeader}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="hanger" size={44} color={theme.colors.secondary} />
                <Text style={styles.emptyStateText}>
                  {isMyProfile
                    ? 'Você ainda não publicou nenhum look.\nToque no botão + para estrear sua vitrine!'
                    : 'Este perfil ainda não publicou nenhum look.'}
                </Text>
              </View>
            }
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={handlePullToRefresh} tintColor={theme.colors.accentText} />
            }
            contentContainerStyle={styles.listContent}
            renderItem={({ item, index }) => (
              index === 0 ? (
                <View style={styles.postFeaturedWrap}>
                  <Text style={styles.featuredLabel}>Em destaque</Text>
                  <TouchableOpacity
                    style={styles.postFeatured}
                    onPress={() => setSelectedPost(item)}
                    activeOpacity={0.88}
                  >
                  <Image source={{ uri: item.imageuri }} style={styles.postFeaturedImg} resizeMode="cover" />
                  <View style={styles.postArchiveInfo}>
                    {item.legenda ? (
                      <Text style={styles.postArchiveCaption} numberOfLines={2}>{item.legenda}</Text>
                    ) : (
                      <Text style={styles.postArchiveCaption}>Look de @{displayUsername}</Text>
                    )}
                    <View style={styles.postArchiveMeta}>
                      {item.marcas ? (
                        <Text style={styles.postTag} numberOfLines={1}>{item.marcas}</Text>
                      ) : null}
                      <Text style={styles.postArchiveLikes}>{item.likes_count || 0} {item.likes_count === 1 ? 'amei' : 'amaram'}</Text>
                      {formatPostDate(item.createdAt) ? (
                        <Text style={styles.postArchiveDate}>{formatPostDate(item.createdAt)}</Text>
                      ) : null}
                    </View>
                  </View>
                </TouchableOpacity>
                </View>
              ) : (
              <TouchableOpacity
                style={styles.postCard}
                onPress={() => setSelectedPost(item)}
                activeOpacity={0.88}
              >
                <Image source={{ uri: item.imageuri }} style={styles.gridImg} resizeMode="cover" />
                <View style={styles.postArchiveInfo}>
                  {item.legenda ? (
                    <Text style={styles.postArchiveCaption} numberOfLines={2}>{item.legenda}</Text>
                  ) : (
                    <Text style={styles.postArchiveCaption}>Look de @{displayUsername}</Text>
                  )}
                  <View style={styles.postArchiveMeta}>
                    {item.marcas ? (
                      <Text style={styles.postTag} numberOfLines={1}>{item.marcas}</Text>
                    ) : null}
                    <Text style={styles.postArchiveLikes}>{item.likes_count || 0} {item.likes_count === 1 ? 'amei' : 'amaram'}</Text>
                    {formatPostDate(item.createdAt) ? (
                      <Text style={styles.postArchiveDate}>{formatPostDate(item.createdAt)}</Text>
                    ) : null}
                  </View>
                </View>
              </TouchableOpacity>
              )
            )}
          />
        )}

        {/* BARRA DE NAVEGAÇÃO PADRONIZADA (TAMANHO VITRINE) */}
        <BottomNav
          activeTab={isMyProfile ? 'Profile' : null}
          onReselect={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
        />

        {/* MODAL COMPLETO: EDITAR PERFIL PÚBLICO */}
        <Modal visible={isEditing} animationType="none" transparent onRequestClose={() => setIsEditing(false)}>
          <View style={styles.editModalOverlay}>
            <Animated.View
              style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.75)', opacity: editEnter.backdropOpacity }]}
            />
            <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setIsEditing(false)} />
            <AnimatedKeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.editSheet, editEnter.contentStyle]}>
              <View style={styles.editSheetHeader}>
                <TouchableOpacity onPress={() => setIsEditing(false)} disabled={savingProfile} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                  <Text style={styles.btnCancelText}>Cancelar</Text>
                </TouchableOpacity>
                <Text style={styles.editSheetTitle}>Editar Perfil</Text>
                <TouchableOpacity onPress={handleSaveProfile} disabled={savingProfile} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                  {savingProfile ? (
                    <ActivityIndicator size="small" color={theme.colors.accentText} />
                  ) : (
                    <Text style={styles.editSheetSaveText}>Salvar</Text>
                  )}
                </TouchableOpacity>
              </View>

              <ScrollView
                contentContainerStyle={styles.editSheetBody}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {/* FOTO DE PERFIL */}
                <View style={styles.editPhotoSection}>
                  <TouchableOpacity style={styles.editPhotoCircle} onPress={handleUpdateAvatar}>
                    {uploadingAvatar ? (
                      <ActivityIndicator color={theme.colors.accentText} />
                    ) : avatarUrl ? (
                      <Image source={{ uri: avatarUrl }} style={{ width: '100%', height: '100%' }} />
                    ) : (
                      <MaterialCommunityIcons name="account" size={38} color={theme.colors.accentText} />
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleUpdateAvatar} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                    <Text style={styles.changePhotoLabel}>Alterar foto de perfil</Text>
                  </TouchableOpacity>
                </View>

                {/* NOME */}
                <Text style={styles.fieldLabel}>Nome de exibição</Text>
                <View style={styles.fieldRow}>
                  <MaterialCommunityIcons name="account-outline" size={19} color={theme.colors.secondary} style={{ marginRight: 10 }} />
                  <TextInput
                    style={styles.fieldInput}
                    placeholder="Como você quer aparecer"
                    placeholderTextColor={theme.colors.secondary}
                    value={editNome}
                    onChangeText={setEditNome}
                    maxLength={45}
                  />
                </View>

                {/* @USERNAME */}
                <Text style={styles.fieldLabel}>Identificador (@username e Login)</Text>
                <View style={styles.fieldRow}>
                  <Text style={styles.atSign}>@</Text>
                  <TextInput
                    style={styles.fieldInput}
                    placeholder="seu.username"
                    placeholderTextColor={theme.colors.secondary}
                    value={editUsername}
                    onChangeText={(t) => setEditUsername(sanitizeUsernameInput(t))}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={30}
                  />
                </View>
                <Text style={styles.fieldHelper}>
                  Você também pode entrar no app digitando @{editUsername || 'username'} na tela de Login.
                </Text>

                {/* BIO */}
                <View style={styles.labelWithCounter}>
                  <Text style={styles.fieldLabel}>Bio</Text>
                  <Text style={styles.counterText}>{editBio.length}/150</Text>
                </View>
                <View style={styles.bioFieldBox}>
                  <TextInput
                    style={styles.bioTextArea}
                    multiline
                    maxLength={150}
                    placeholder="Fale sobre suas referências, marcas favoritas e estilo..."
                    placeholderTextColor={theme.colors.secondary}
                    value={editBio}
                    onChangeText={setEditBio}
                  />
                </View>

                {/* ESTILO PRINCIPAL */}
                <Text style={styles.fieldLabel}>Estética / Estilo Principal</Text>
                <View style={styles.styleChipsWrap}>
                  {STYLE_OPTIONS.map((opt) => {
                    const active = editEstilo === opt;
                    return (
                      <TouchableOpacity
                        key={opt}
                        style={[styles.styleChipOption, active && styles.styleChipOptionActive]}
                        onPress={() => setEditEstilo(active ? '' : opt)}
                      >
                        <Text style={[styles.styleChipOptionText, active && styles.styleChipOptionTextActive]}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* LOCALIZAÇÃO */}
                <Text style={styles.fieldLabel}>Localização (opcional)</Text>
                <View style={styles.fieldRow}>
                  <MaterialCommunityIcons name="map-marker-outline" size={19} color={theme.colors.secondary} style={{ marginRight: 10 }} />
                  <TextInput
                    style={styles.fieldInput}
                    placeholder="Ex: São Paulo, SP"
                    placeholderTextColor={theme.colors.secondary}
                    value={editLocalizacao}
                    onChangeText={setEditLocalizacao}
                    maxLength={40}
                  />
                </View>

                {/* LINK / REDE SOCIAL */}
                <Text style={styles.fieldLabel}>Link na Bio (opcional)</Text>
                <View style={styles.fieldRow}>
                  <MaterialCommunityIcons name="link-variant" size={19} color={theme.colors.secondary} style={{ marginRight: 10 }} />
                  <TextInput
                    style={styles.fieldInput}
                    placeholder="Ex: instagram.com/seuuser ou sua loja"
                    placeholderTextColor={theme.colors.secondary}
                    value={editWebsite}
                    onChangeText={setEditWebsite}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={80}
                  />
                </View>

                {/* ATALHO PARA CONFIGURAÇÕES DE LOGIN */}
                <TouchableOpacity
                  style={styles.loginSettingsShortcut}
                  onPress={() => {
                    setIsEditing(false);
                    navigation.navigate('Settings');
                  }}
                >
                  <MaterialCommunityIcons name="shield-lock-outline" size={18} color={theme.colors.accentText} />
                  <Text style={styles.loginSettingsShortcutText}>
                    Configurações de Login, E-mail e Senha
                  </Text>
                  <MaterialCommunityIcons name="chevron-right" size={18} color={theme.colors.accentText} />
                </TouchableOpacity>
              </ScrollView>
            </AnimatedKeyboardAvoidingView>
          </View>
        </Modal>

        {/* MODAL DETALHE DO POST */}
        <Modal visible={!!selectedPost} animationType="none" transparent onRequestClose={() => setSelectedPost(null)}>
          <View style={styles.modalOverlay}>
            <Animated.View
              style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.82)', opacity: postEnter.backdropOpacity }]}
            />
            <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setSelectedPost(null)} />
            {selectedPost && (
              <Animated.View style={[styles.postDetailModal, postEnter.contentStyle]}>
                <View style={styles.postDetailHeader}>
                  <Text style={styles.postDetailUser}>@{displayUsername}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    {isMyProfile && (
                      <TouchableOpacity onPress={() => handleDeletePost(selectedPost)} style={{ padding: 12 }}>
                        <MaterialCommunityIcons name="trash-can-outline" size={22} color={theme.colors.danger} />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => setSelectedPost(null)} style={{ padding: 12 }}>
                      <MaterialCommunityIcons name="close" size={24} color={theme.colors.secondary} />
                    </TouchableOpacity>
                  </View>
                </View>

                <ScrollView showsVerticalScrollIndicator={false}>
                  <Image source={{ uri: selectedPost.imageuri }} style={styles.postDetailImg} resizeMode="cover" />
                  <View style={styles.postDetailBody}>
                    <View style={styles.postDetailLikes}>
                      <MaterialCommunityIcons name="heart" size={20} color={theme.colors.accentText} />
                      <Text style={styles.postDetailLikesText}>{selectedPost.likes_count || 0} {selectedPost.likes_count === 1 ? 'amei' : 'amaram'}</Text>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 14, paddingVertical: 2 }}
                        onPress={() => {
                          const targetId = selectedPost.id;
                          setSelectedPost(null);
                          setCommentPostId(targetId);
                        }}
                      >
                        <MaterialCommunityIcons name="chat-outline" size={19} color={theme.colors.accentText} />
                        <Text style={[styles.postDetailLikesText, { color: theme.colors.accentText, marginLeft: 5 }]}>
                          {selectedPost.comments_count || 0} comentários
                        </Text>
                      </TouchableOpacity>
                    </View>
                    {selectedPost.legenda ? (
                      <Text style={styles.postDetailCaption}>{selectedPost.legenda}</Text>
                    ) : null}
                    {selectedPost.marcas ? (
                      <View style={styles.postDetailChip}>
                        <MaterialCommunityIcons name="tag-outline" size={13} color={theme.colors.accentText} />
                        <Text style={styles.postDetailChipText}>{selectedPost.marcas}</Text>
                      </View>
                    ) : null}
                  </View>
                </ScrollView>
              </Animated.View>
            )}
          </View>
        </Modal>

        {/* MODAL DE COMENTÁRIOS A PARTIR DO PERFIL */}
        <CommentsModal
          visible={!!commentPostId}
          postId={commentPostId}
          currentUser={currentUser}
          onClose={() => setCommentPostId(null)}

          onCommentCountChange={(postId, nextCount) => {
            setUserPosts((prev) =>
              prev.map((p) => (p.id === postId ? { ...p, comments_count: nextCount } : p))
            );
          }}
          onNavigateProfile={(targetUser) =>
            navigation.navigate('Profile', {
              profileUser: targetUser,
              currentUser,
            })
          }
        />

        {/* MODAL SEGUIDORES / SEGUINDO */}
        <Modal
          visible={followListModal.visible}
          animationType="none"
          transparent
          onRequestClose={() => setFollowListModal((prev) => ({ ...prev, visible: false }))}
        >
          <View style={styles.modalOverlay}>
            <Animated.View
              style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.82)', opacity: followEnter.backdropOpacity }]}
            />
            <Pressable
              style={StyleSheet.absoluteFillObject}
              onPress={() => setFollowListModal((prev) => ({ ...prev, visible: false }))}
            />
            <Animated.View style={[styles.modalContent, { width: '100%', maxWidth: 420, maxHeight: '70%' }, followEnter.contentStyle]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <Text style={[styles.modalHeader, { marginBottom: 0 }]}>{followListModal.title}</Text>
                <TouchableOpacity onPress={() => setFollowListModal((prev) => ({ ...prev, visible: false }))} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                  <MaterialCommunityIcons name="close" size={24} color={theme.colors.secondary} />
                </TouchableOpacity>
              </View>

              {followListModal.loading ? (
                <View style={{ gap: 12, marginVertical: 8 }}>
                  {[0, 1, 2].map((i) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <Skeleton width={42} height={42} borderRadius={8} />
                      <View style={{ flex: 1, gap: 6 }}>
                        <Skeleton width="50%" height={14} />
                        <Skeleton width="35%" height={12} />
                      </View>
                    </View>
                  ))}
                </View>
              ) : followListModal.users.length === 0 ? (
                <Text style={{ color: theme.colors.secondary, textAlign: 'center', marginVertical: 24 }}>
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
                          <MaterialCommunityIcons name="account" size={20} color={theme.colors.accentText} />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: theme.colors.ink, fontWeight: 'bold', fontSize: 14 }}>@{u.username}</Text>
                        <Text style={{ color: theme.colors.secondary, fontSize: 12 }}>{u.nome}</Text>
                      </View>
                      <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.secondary} />
                    </TouchableOpacity>
                  )}
                />
              )}
            </Animated.View>
          </View>
        </Modal>
      </SafeAreaView>
    </View>
  );
}

function makeStyles(theme) { return StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' },
  responsiveContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    backgroundColor: theme.colors.paper,
    position: 'relative',
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'web' ? 16 : (Platform.OS === 'ios' ? 50 : 35),
    paddingBottom: 12,
    width: '100%',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.line,
    backgroundColor: theme.colors.paper,
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  settingsBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topLogo: { color: theme.colors.purpleText, fontSize: 16, fontWeight: '700', letterSpacing: 0.4 },
  gridList: { flex: 1, width: '100%' },
  // Cabeçalho em papel, sem bloco roxo destacado: o roxo fica
  // só como acento (@, tag de estilo, botão Editar Perfil).
  headerWrap: { backgroundColor: theme.colors.paper },
  headerArea: {
    alignItems: 'flex-start',
    paddingTop: 22,
    paddingBottom: 24,
    paddingHorizontal: 20,
    backgroundColor: theme.colors.paper,
  },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', width: '100%', marginBottom: 16 },
  avatarBox: {
    width: 86,
    height: 86,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.line,
    overflow: 'hidden',
    backgroundColor: theme.colors.lilacBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  headerTopInfo: { flex: 1, marginLeft: 12 },
  headerTopHandle: { color: theme.colors.ink, fontSize: 15, fontWeight: '700' },
  headerTopMeta: { color: theme.colors.secondary, fontSize: 12, marginTop: 2 },
  profileName: { color: theme.colors.ink, fontSize: 30, fontWeight: '800' },
  metaBadgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 10 },
  styleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.colors.lilacBg,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  styleBadgeText: { color: theme.colors.accentText, fontSize: 12, fontWeight: '700' },
  bioDisplay: { color: theme.colors.secondary, fontSize: 14, lineHeight: 20 },
  bioPlaceholder: { color: theme.colors.secondary, fontStyle: 'italic' },
  websiteLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  websiteLinkText: { color: theme.colors.accentText, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  statsCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
    paddingVertical: 12,
  },
  statCell: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { width: 1, height: 32, backgroundColor: theme.colors.line },
  statNum: { color: theme.colors.ink, fontSize: 18, fontWeight: 'bold' },
  statLab: { color: theme.colors.secondary, fontSize: 12, fontWeight: '600' },
  myActionsRow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 16 },
  editActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.purple,
    paddingHorizontal: 22,
    height: 46,
    borderRadius: theme.radius.pill,
  },
  editActionPrimaryText: { color: theme.colors.white, fontSize: 13, fontWeight: 'bold', marginLeft: 7 },
  closetActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.card,
    paddingHorizontal: 18,
    height: 46,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  closetActionText: { color: theme.colors.purpleText, fontSize: 13, fontWeight: '600', marginLeft: 7 },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.lilacBg,
    paddingHorizontal: 18,
    height: 46,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  followActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    paddingHorizontal: 28,
    height: 46,
    borderRadius: theme.radius.pill,
    minWidth: 120,
    justifyContent: 'center',
  },
  followActionText: { color: theme.colors.purpleText, fontSize: 13, fontWeight: 'bold', marginLeft: 8 },
  followingActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.lilacBg,
    paddingHorizontal: 28,
    height: 46,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.line,
    minWidth: 120,
    justifyContent: 'center',
  },
  followingActionText: { color: theme.colors.accentText, fontSize: 13, fontWeight: 'bold', marginLeft: 8 },
  emptyState: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 40 },
  emptyStateText: { color: theme.colors.secondary, fontSize: 13, marginTop: 12, textAlign: 'center', lineHeight: 20 },
  sectionDivider: { flexDirection: 'row', alignItems: 'center', width: '100%', paddingHorizontal: 20, marginTop: 22, marginBottom: 14 },
  dividerLine: { flex: 1, height: 1, backgroundColor: theme.colors.line },
  dividerText: { color: theme.colors.accentText, fontSize: 12, marginHorizontal: 15, fontWeight: '700' },
  listContent: { paddingBottom: 115 },
  postCard: {
    flexDirection: 'row',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.line,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  postFeaturedWrap: { marginHorizontal: 16, marginBottom: 12 },
  featuredLabel: {
    color: theme.colors.accentText,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
  },
  postFeatured: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  postFeaturedImg: { width: '100%', height: 320 },
  gridImg: { width: 96, height: 96 },
  postArchiveInfo: { flex: 1, padding: 12, justifyContent: 'center' },
  postArchiveCaption: { color: theme.colors.ink, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  postArchiveMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 },
  postArchiveLikes: { color: theme.colors.accentText, fontSize: 12, fontWeight: '700' },
  postArchiveDate: { color: theme.colors.secondary, fontSize: 12 },
  postTag: { color: theme.colors.accentText, fontSize: 12, fontWeight: 'bold', maxWidth: '65%' },

  // MODAL EDITAR PERFIL (BOTTOM SHEET)
  editModalOverlay: { flex: 1, backgroundColor: 'transparent', justifyContent: 'flex-end', alignItems: 'center' },
  editSheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: theme.radius.md,
    borderTopRightRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  editSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.line,
  },
  editSheetTitle: { color: theme.colors.ink, fontSize: 17, fontWeight: 'bold' },
  editSheetSaveText: { color: theme.colors.accentText, fontSize: 15, fontWeight: 'bold' },
  editSheetBody: { padding: 20, paddingBottom: 40 },
  editPhotoSection: { alignItems: 'center', marginBottom: 20 },
  editPhotoCircle: {
    width: 82,
    height: 82,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    overflow: 'hidden',
    backgroundColor: theme.colors.lilacBg,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  changePhotoLabel: { color: theme.colors.accentText, fontSize: 13, fontWeight: '600' },
  fieldLabel: { color: theme.colors.secondary, fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 12 },
  labelWithCounter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 6 },
  counterText: { color: theme.colors.secondary, fontSize: 12 },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    height: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  atSign: { color: theme.colors.accentText, fontSize: 16, fontWeight: '700', marginRight: 6 },
  fieldInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    color: theme.colors.ink,
    fontSize: 16,
    outlineStyle: 'none',
    backgroundColor: 'transparent',
  },
  fieldHelper: { color: theme.colors.secondary, fontSize: 12, marginTop: 5, lineHeight: 15 },
  bioFieldBox: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  bioTextArea: { color: theme.colors.ink, fontSize: 16, minHeight: 72, textAlignVertical: 'top', outlineStyle: 'none' },
  styleChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  styleChipOption: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  styleChipOptionActive: {
    backgroundColor: theme.colors.lilacBg,
    borderColor: theme.colors.accent,
  },
  styleChipOptionText: { color: theme.colors.secondary, fontSize: 12, fontWeight: '600' },
  styleChipOptionTextActive: { color: theme.colors.accentText, fontWeight: '700' },
  loginSettingsShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 24,
    padding: 14,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.lilacBg,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  loginSettingsShortcutText: { flex: 1, color: theme.colors.accentText, fontSize: 13, fontWeight: '600' },

  // OUTROS MODAIS
  modalOverlay: { flex: 1, backgroundColor: 'transparent', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: theme.colors.card, borderRadius: theme.radius.md, padding: 24, borderWidth: 1, borderColor: theme.colors.line },
  modalHeader: { color: theme.colors.ink, fontSize: 19, fontWeight: 'bold', marginBottom: 18 },
  btnCancelText: { color: theme.colors.secondary, fontWeight: 'bold', fontSize: 14 },
  postDetailModal: {
    width: '100%',
    maxWidth: 430,
    maxHeight: '86%',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  postDetailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.line,
  },
  postDetailUser: { color: theme.colors.ink, fontWeight: 'bold', fontSize: 15 },
  postDetailImg: { width: '100%', height: 380, backgroundColor: theme.colors.lilacBg },
  postDetailBody: { padding: 16 },
  postDetailLikes: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  postDetailLikesText: { color: theme.colors.ink, fontSize: 13, fontWeight: '600' },
  postDetailCaption: { color: theme.colors.secondary, fontSize: 14, lineHeight: 20, marginBottom: 10 },
  postDetailChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: theme.colors.lilacBg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
    gap: 6,
  },
  postDetailChipText: { color: theme.colors.accentText, fontSize: 12, fontWeight: '700' },
  followUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.line,
    gap: 12,
  },
  followUserAvatar: {
    width: 42,
    height: 42,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.line,
    overflow: 'hidden',
    backgroundColor: theme.colors.lilacBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  skeletonWrap: { flex: 1, paddingHorizontal: 16, paddingTop: 8, gap: 12 },
  skeletonRow: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
    overflow: 'hidden',
  },
  skeletonTextCol: { flex: 1, justifyContent: 'center', gap: 8, paddingVertical: 12, paddingRight: 12 },
});
}
