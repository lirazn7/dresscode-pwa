import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity,
  FlatList, StatusBar, Image, Modal, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform,
  Pressable, RefreshControl, Share, Alert, Animated
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../themeContext';
import { useReducedMotion, FadeIn, PressFeedback, motionTokens } from '../motion';
import DressCodeLogo from '../components/DressCodeLogo';
import { useAuth } from '../contexts/AuthContext';
import { useIsFocused } from '@react-navigation/native';

// Importação dos serviços integrados ao Firebase
import { getPosts, toggleLike, toggleFollow } from '../services/postService';
import BottomNav from '../components/BottomNav';
import CommentsModal from '../components/CommentsModal';
import Skeleton from '../components/Skeleton';

// Entrada do feed: cada card anima UMA só vez (primeira montagem daquele
// post id). O Set compartilhado (animatedIdsRef) impede re-animar ao rolar
// ou voltar à tela; a decisão fica guardada no ref da própria instância
// para o tipo de elemento não trocar enquanto o card está montado.
function FeedCardEntry({ postId, index, animatedIdsRef, children }) {
  const shouldAnimateRef = useRef(null);
  if (shouldAnimateRef.current === null) {
    const firstTime = !animatedIdsRef.current.has(postId);
    if (firstTime) animatedIdsRef.current.add(postId);
    shouldAnimateRef.current = firstTime;
  }
  if (!shouldAnimateRef.current) return <>{children}</>;
  return (
    <FadeIn
      delay={Math.min(index ?? 0, 7) * motionTokens.durations.stagger}
      y={12}
      duration={motionTokens.durations.enter}
    >
      {children}
    </FadeIn>
  );
}

export default function VitrineScreen({ navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const isFocused = useIsFocused();
  const { user, signOut, refreshUser } = useAuth();
  const listRef = useRef(null);

  const reducedMotion = useReducedMotion();
  // Ids de posts cuja entrada já foi animada (não re-anima ao rolar/voltar)
  const animatedPostIds = useRef(new Set());
  // Animated.Values do pop do "Amei", por post id — criados sob demanda,
  // guardados no Map e nunca destruídos ao rolar
  const likeAnims = useRef(new Map());
  const getLikeAnims = (postId) => {
    let anims = likeAnims.current.get(postId);
    if (!anims) {
      anims = { heart: new Animated.Value(1), count: new Animated.Value(1) };
      likeAnims.current.set(postId, anims);
    }
    return anims;
  };
  // Pop de mola no coração + bump no contador; sem animação se reduced motion
  const playLikePop = (postId) => {
    if (reducedMotion) return;
    const anims = getLikeAnims(postId);
    anims.heart.setValue(1);
    anims.count.setValue(1);
    Animated.parallel([
      Animated.sequence([
        Animated.spring(anims.heart, { toValue: 1.3, friction: 7, tension: 90, useNativeDriver: true }),
        Animated.spring(anims.heart, { toValue: 1, friction: 7, tension: 90, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.spring(anims.count, { toValue: 1.15, friction: 7, tension: 90, useNativeDriver: true }),
        Animated.spring(anims.count, { toValue: 1, friction: 7, tension: 90, useNativeDriver: true }),
      ]),
    ]).start();
  };

  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lastDoc, setLastDoc] = useState(null);
  const [hasMore, setHasMore] = useState(true);
  const [showComments, setShowComments] = useState(false);
  const [activePostId, setActivePostId] = useState(null);
  const [fullImage, setFullImage] = useState(null);
  // "Guardar no meu closet" — LOCAL APENAS: não existe serviço de salvar
  // no back-end, então nada aqui toca o Firestore. Os ids dos posts ficam
  // em AsyncStorage (@dresscode_saved_looks:<uid>) e podem migrar para
  // uma coleção Firestore depois, sem mudar a interface.
  const [savedLookIds, setSavedLookIds] = useState([]);
  const savedKey = `@dresscode_saved_looks:${user?.uid || user?.id || 'anon'}`;

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(savedKey);
        if (alive && raw) setSavedLookIds(JSON.parse(raw));
      } catch (_) {}
    })();
    return () => { alive = false; };
  }, [user?.uid, user?.id]);

  const toggleSavedLook = async (postId) => {
    const next = savedLookIds.includes(postId)
      ? savedLookIds.filter((id) => id !== postId)
      : [...savedLookIds, postId];
    setSavedLookIds(next); // otimista
    try { await AsyncStorage.setItem(savedKey, JSON.stringify(next)); } catch (_) {}
  };

  // Busca a primeira página do feed (RNF01)
  const fetchPosts = async (isPullRefresh = false) => {
    try {
      const secureUserId = user?.uid || user?.id;
      if (!secureUserId) { setLoading(false); setRefreshing(false); return; }
      if (isPullRefresh) setRefreshing(true);

      const { posts: dadosDoBanco, lastDoc: novoLastDoc, hasMore: maisPosts } = await getPosts(secureUserId);

      setPosts(dadosDoBanco || []);
      setLastDoc(novoLastDoc);
      setHasMore(maisPosts);
    } catch (error) {
      console.log("Erro ao carregar posts:", error);
      setPosts([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Busca a próxima página ao chegar no fim do feed
  const fetchMorePosts = async () => {
    const secureUserId = user?.uid || user?.id;
    if (!secureUserId || loadingMore || !hasMore || !lastDoc) return;

    setLoadingMore(true);
    try {
      const { posts: novosPosts, lastDoc: novoLastDoc, hasMore: maisPosts } = await getPosts(secureUserId, lastDoc);
      setPosts(currentPosts => [...currentPosts, ...(novosPosts || [])]);
      setLastDoc(novoLastDoc);
      setHasMore(maisPosts);
    } catch (error) {
      console.log("Erro ao carregar mais posts:", error);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (isFocused) {
      fetchPosts();
      refreshUser?.();
    }
  }, [isFocused, user?.uid, user?.id]);

  const handleLike = async (postId) => {
    const secureUserId = user?.uid || user?.id;
    if (!secureUserId) return;

    // Atualização otimista na interface (UX instantânea)
    setPosts(currentPosts =>
      currentPosts.map(p => {
        if (p.id === postId) {
          const currentCount = parseInt(p.likes_count || 0, 10);
          const newCount = p.isLiked ? currentCount - 1 : currentCount + 1;
          return { ...p, isLiked: !p.isLiked, likes_count: newCount };
        }
        return p;
      })
    );
    await toggleLike(secureUserId, postId);
  };

  const handleFollow = async (targetId) => {
    const secureUserId = user?.uid || user?.id;
    if (!secureUserId) return;

    const sucesso = await toggleFollow(secureUserId, targetId);
    if (sucesso) fetchPosts();
  };

  const handleOpenComments = (postId) => {
    setActivePostId(postId);
    setShowComments(true);
  };

  const handleCommentCountChange = (postId, nextCount) => {
    setPosts((currentPosts) =>
      currentPosts.map((p) => (p.id === postId ? { ...p, comments_count: nextCount } : p))
    );
  };

  const handleSharePost = async (item) => {
    const shareUrl = Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.origin
      : 'https://dresscode-pwa.onrender.com';
    const text = item.legenda
      ? `Confira o look de @${item.username} no DressCode: "${item.legenda}"`
      : `Confira o look de @${item.username} no DressCode!`;

    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
        if (navigator.share) {
          await navigator.share({ title: 'DressCode', text, url: shareUrl });
          return;
        }
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(`${text} — ${shareUrl}`);
          Alert.alert('Link copiado!', 'O link do look foi copiado para a área de transferência.');
          return;
        }
      }
      await Share.share({ message: `${text} ${shareUrl}` });
    } catch (_) {
      // Cancelado pelo usuário
    }
  };

  // ── CARTÃO "VITRINE": sem a fileirinha de ícones do Instagram.
  // Ações numa faixa roxa nomeada: "Amei" (com contagem) / "Comentar" /
  // "Guardar no meu closet" (local, AsyncStorage). handleLike continua
  // chamando toggleLike com atualização otimista; compartilhar fica como
  // ação secundária textual, não ícone de avião.
  const renderPost = ({ item, index }) => {
    const hasImage = item.imageuri && item.imageuri.trim() !== '';
    const isOwnPost = item.userid === (user?.uid || user?.id);
    const isSaved = savedLookIds.includes(item.id);
    const likeCount = parseInt(item.likes_count || 0, 10);

    const card = (
      <View style={styles.lookCard}>
        <View style={styles.cardHeader}>
          <TouchableOpacity
            style={styles.cardHeaderUser}
            onPress={() => navigation.navigate('Profile', { profileUser: { id: item.userid, username: item.username, nome: item.nome, avatar_url: item.avatar_url }, currentUser: user })}
            accessibilityRole="button"
            accessibilityLabel={`Ir para o perfil de ${item.username}`}
          >
            <View style={styles.avatarSquare}>
              {item.avatar_url ? (
                <Image source={{ uri: item.avatar_url }} style={styles.avatarImg} />
              ) : (
                <MaterialCommunityIcons name="account" size={18} color={theme.colors.accentSoft} />
              )}
            </View>
            <Text style={styles.postUsername}>@{item.username}</Text>
          </TouchableOpacity>

          {!isOwnPost && (
            <PressFeedback
              style={[styles.followBtn, item.isFollowing && styles.followingBtn]}
              onPress={() => handleFollow(item.userid)}
              accessibilityRole="button"
              accessibilityLabel={item.isFollowing ? `Deixar de seguir ${item.username}` : `Seguir ${item.username}`}
            >
              <Text style={[styles.followText, item.isFollowing && styles.followingText]}>
                {item.isFollowing ? 'Seguindo' : 'Seguir'}
              </Text>
            </PressFeedback>
          )}
        </View>

        <Pressable
          onPress={() => hasImage && setFullImage(item.imageuri)}
          onLongPress={() => hasImage && setFullImage(item.imageuri)}
          delayLongPress={400}
          accessible={true}
          accessibilityRole="imagebutton"
          accessibilityLabel={`Look postado por ${item.username}. Legenda: ${item.legenda}`}
        >
          {hasImage ? (
            <Image source={{ uri: item.imageuri }} style={styles.lookImage} fadeDuration={200} />
          ) : (
            <View style={[styles.lookImage, styles.lookImageEmpty]}>
              <MaterialCommunityIcons name="image-off-outline" size={36} color={theme.colors.muted} />
              <Text style={styles.lookImageEmptyText}>Mídia Indisponível</Text>
            </View>
          )}
        </Pressable>

        <View style={styles.cardFooter}>
          {item.legenda ? <Text style={styles.postDescription} numberOfLines={4}>{item.legenda}</Text> : null}

          {item.marcas ? (
            <View style={styles.tagChip}>
              <MaterialCommunityIcons name="tag-outline" size={13} color={theme.colors.accentText} />
              <Text style={styles.tagChipText}>{item.marcas}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={styles.shareTextBtn}
            onPress={() => handleSharePost(item)}
            accessibilityRole="button"
            accessibilityLabel="Compartilhar look"
          >
            <MaterialCommunityIcons name="share-outline" size={16} color={theme.colors.accentText} />
            <Text style={styles.shareText}>Compartilhar</Text>
          </TouchableOpacity>
        </View>

        {/* Faixa roxa de ações — substitui a interactionRow de ícones */}
        <View style={styles.lookActions}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => { playLikePop(item.id); handleLike(item.id); }}
            accessibilityRole="button"
            accessibilityLabel={item.isLiked ? 'Desfazer amei' : 'Amei'}
          >
            <Animated.View style={{ transform: [{ scale: getLikeAnims(item.id).heart }] }}>
              <MaterialCommunityIcons
                name={item.isLiked ? 'heart' : 'heart-outline'}
                size={20}
                color={item.isLiked ? theme.colors.accentSoft : theme.colors.white}
              />
            </Animated.View>
            <Animated.View style={{ transform: [{ scale: getLikeAnims(item.id).count }] }}>
              <Text style={styles.actionBtnText}>
                {likeCount} {likeCount === 1 ? 'amou' : 'amaram'}
              </Text>
            </Animated.View>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleOpenComments(item.id)}
            accessibilityRole="button"
            accessibilityLabel="Comentar"
          >
            <MaterialCommunityIcons name="chat-outline" size={20} color={theme.colors.white} />
            <Text style={styles.actionBtnText}>{item.comments_count || 0} {item.comments_count === 1 ? 'comentário' : 'comentários'}</Text>
          </TouchableOpacity>
          <PressFeedback
            style={[styles.saveLookBtn, isSaved && styles.saveLookBtnSaved]}
            onPress={() => toggleSavedLook(item.id)}
            accessibilityRole="button"
            accessibilityLabel={isSaved ? 'Guardado no seu closet' : 'Guardar no meu closet'}
          >
            <MaterialCommunityIcons
              name={isSaved ? 'tag-check' : 'tag-outline'}
              size={20}
              color={isSaved ? theme.colors.purple : theme.colors.white}
            />
            <Text style={[styles.saveLookBtnText, isSaved && styles.saveLookBtnTextSaved]}>
              {isSaved ? 'Guardado no seu closet' : 'Guardar no meu closet'}
            </Text>
          </PressFeedback>
        </View>

        {/* Guardar é LOCAL (AsyncStorage) — avisa que não sai deste aparelho */}
        {isSaved && (reducedMotion ? (
          <Text style={styles.localOnlyNote}>Salvo somente neste aparelho</Text>
        ) : (
          <FadeIn duration={motionTokens.durations.fade} y={0}>
            <Text style={styles.localOnlyNote}>Salvo somente neste aparelho</Text>
          </FadeIn>
        ))}
      </View>
    );

    return (
      <FeedCardEntry postId={item.id} index={index} animatedIdsRef={animatedPostIds}>
        {card}
      </FeedCardEntry>
    );
  };

  if (loading) {
    return (
      <View style={styles.skeletonContainer}>
        <View style={styles.skeletonFeed}>
          {[0, 1].map((i) => (
            <View key={i} style={styles.skeletonCard}>
              <View style={styles.skeletonHeader}>
                <Skeleton width={34} height={34} borderRadius={8} />
                <Skeleton width="45%" height={14} borderRadius={8} />
              </View>
              <Skeleton width="100%" height={280} borderRadius={16} />
              <Skeleton width="80%" height={14} borderRadius={8} />
              <Skeleton width="60%" height={14} borderRadius={8} />
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.outerContainer}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      {/* Coluna mobile 480px centralizada */}
      <View style={styles.responsiveContainer}>

        {/* HEADER / TOPBAR — appbar roxa com a logo DC */}
        <View style={styles.topBar}>
          <View style={styles.topBarBrand}>
            <DressCodeLogo size={44} color="#fff" />
            <Text style={styles.headerTitle}>Vitrine</Text>
          </View>
          <TouchableOpacity
            onPress={() => navigation.navigate('Settings')}
            accessibilityLabel="Configurações e Conta"
          >
            <MaterialCommunityIcons name="cog-outline" size={23} color={theme.colors.accentSoft} />
          </TouchableOpacity>
        </View>

        {/* FEED DE POSTS — lista vertical de cartões, não paginação em tela cheia */}
        <FlatList
          ref={listRef}
          data={posts}
          keyExtractor={(item) => item.id}
          renderItem={renderPost}
          showsVerticalScrollIndicator={false}
          style={{ flex: 1, width: '100%' }}
          contentContainerStyle={styles.listContent}
          onEndReached={fetchMorePosts}
          onEndReachedThreshold={0.5}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchPosts(true)}
              tintColor={theme.colors.accentText}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyFeed}>
              <MaterialCommunityIcons name="hanger" size={44} color={theme.colors.emptyIcon} />
              <Text style={styles.emptyFeedText}>Nenhum look na sua vitrine ainda.{'\n'}Explore perfis ou publique o primeiro!</Text>
            </View>
          }
          ListFooterComponent={loadingMore ? (
            <ActivityIndicator size="small" color={theme.colors.accentText} style={{ marginVertical: 20 }} />
          ) : null}
        />

        {/* NAVEGAÇÃO INFERIOR PADRONIZADA */}
        <BottomNav
          activeTab="Vitrine"
          onReselect={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
        />

      </View>

      {/* MODAL DE IMAGEM CHEIA */}
      <Modal visible={!!fullImage} animationType="fade" transparent>
        <Pressable style={styles.fullImageOverlay} onPress={() => setFullImage(null)}>
          <Image source={{ uri: fullImage }} style={styles.fullImage} resizeMode="contain" />
        </Pressable>
      </Modal>

      {/* MODAL DE COMENTÁRIOS RESPONSIVO (MOBILE & DESKTOP) */}
      <CommentsModal
        visible={showComments}
        postId={activePostId}
        currentUser={user}
        onClose={() => setShowComments(false)}
        onCommentCountChange={handleCommentCountChange}
        onNavigateProfile={(targetUser) =>
          navigation.navigate('Profile', {
            profileUser: targetUser,
            currentUser: user,
          })
        }
      />

    </View>
  );
}

// ── ESTILOS DA COLUNA MOBILE ───────────────────────────────────────────────
function makeStyles(theme) { return StyleSheet.create({
  outerContainer: { flex: 1, backgroundColor: theme.colors.bg, alignItems: 'center', justifyContent: 'center' },
  responsiveContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    backgroundColor: theme.colors.lilacBg,
    position: 'relative',
    overflow: 'hidden',
  },
  // Cartão branco sobre o fundo lilás — sem card interno lilás, sem borda lilás, sem sombra pesada
  lookCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
    marginBottom: theme.spacing.lg,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  cardHeaderUser: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarSquare: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: theme.colors.purple,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  postUsername: {
    color: theme.colors.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  followBtn: {
    backgroundColor: theme.colors.purple,
    paddingHorizontal: 16,
    paddingVertical: 6,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: theme.radius.pill,
  },
  followingBtn: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: theme.colors.accent,
  },
  followText: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  followingText: {
    color: theme.colors.accentText,
  },
  lookImage: {
    width: '100%',
    height: 420,
    backgroundColor: theme.colors.lilacBg,
  },
  lookImageEmpty: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  lookImageEmptyText: {
    color: theme.colors.secondary,
    fontSize: 13,
    marginTop: 8,
    fontWeight: '600',
  },
  cardFooter: {
    padding: 16,
    paddingBottom: 8,
  },
  postDescription: {
    color: theme.colors.secondary,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.lilacBg,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginTop: 4,
    borderWidth: 1,
    borderColor: theme.colors.accentSoft,
  },
  tagChipText: {
    color: theme.colors.accentText,
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 5,
  },
  shareTextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 8,
    marginTop: 4,
  },
  shareText: {
    color: theme.colors.accentText,
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 6,
  },
  // Faixa roxa de ações — substitui a fileirinha de ícones
  lookActions: {
    backgroundColor: theme.colors.purple,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  actionBtnText: {
    color: theme.colors.white,
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 8,
  },
  saveLookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: theme.radius.pill,
    marginTop: 4,
  },
  saveLookBtnSaved: {
    backgroundColor: theme.colors.accentSoft,
  },
  saveLookBtnText: {
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },
  saveLookBtnTextSaved: {
    color: theme.colors.purple,
  },
  localOnlyNote: {
    color: theme.colors.secondary,
    fontSize: 12,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  skeletonContainer: {
    flex: 1,
    backgroundColor: theme.colors.lilacBg,
    alignItems: 'center',
  },
  skeletonFeed: {
    width: '100%',
    maxWidth: 480,
    padding: 16,
    gap: 16,
  },
  skeletonCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
    padding: 16,
    gap: 12,
  },
  skeletonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  listContent: {
    paddingTop: Platform.OS === 'web' ? 76 : 95,
    paddingBottom: 120,
    paddingHorizontal: 16,
  },
  emptyFeed: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  emptyFeedText: {
    color: theme.colors.secondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 15,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'web' ? 16 : (Platform.OS === 'ios' ? 50 : 35),
    paddingBottom: 15,
    zIndex: 10,
    backgroundColor: theme.colors.purple,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.lineDark,
  },
  topBarBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    color: theme.colors.white,
    fontSize: 20,
    fontWeight: '700',
  },
  fullImageOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: '95%',
    height: '80%',
  },
});
}
