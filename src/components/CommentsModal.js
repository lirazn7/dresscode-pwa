import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Animated,
  Easing,
  Modal,
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  Pressable,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getComments, addComment, deleteComment } from '../services/postService';
import { useReducedMotion, motionTokens } from '../motion';
import { useTheme } from '../themeContext';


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

export default function CommentsModal({
  visible,
  postId,
  currentUser,
  onClose,
  onCommentCountChange,
  onNavigateProfile,
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [comments, setComments] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState('');
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(null);

  const { backdropOpacity, contentStyle } = useModalEnter(visible);

  const listRef = useRef(null);
  const inputRef = useRef(null);
  const currentUserId = currentUser?.uid || currentUser?.id;

  // Carrega comentários sempre que abrir para um post
  useEffect(() => {
    let active = true;
    if (!visible || !postId) {
      setComments([]);
      setText('');
      return;
    }

    setLoadingList(true);
    getComments(postId)
      .then((data) => {
        if (active) setComments(data || []);
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });

    return () => {
      active = false;
    };
  }, [visible, postId]);

  // Adapta a folha de comentários ao teclado virtual no celular (iOS Safari / Android Chrome PWA)
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') {
      setKeyboardInset(0);
      setViewportHeight(null);
      return;
    }

    const vv = window.visualViewport;
    if (!vv) return;

    const updateViewport = () => {
      const fullHeight = window.innerHeight || vv.height;
      const offsetBottom = Math.max(0, fullHeight - vv.height - vv.offsetTop);
      setKeyboardInset(offsetBottom);
      setViewportHeight(vv.height);
    };

    updateViewport();
    vv.addEventListener('resize', updateViewport);
    vv.addEventListener('scroll', updateViewport);

    return () => {
      vv.removeEventListener('resize', updateViewport);
      vv.removeEventListener('scroll', updateViewport);
    };
  }, [visible]);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || !postId || !currentUserId || sending) return;

    setSending(true);
    try {
      const created = await addComment(currentUserId, postId, trimmed);
      if (created) {
        setText('');
        const updated = await getComments(postId);
        setComments(updated);
        onCommentCountChange?.(postId, updated.length);
        setTimeout(() => {
          listRef.current?.scrollToEnd?.({ animated: true });
        }, 80);
      } else {
        Alert.alert('Erro', 'Não foi possível enviar seu comentário agora. Tente novamente.');
      }
    } catch (_) {
      Alert.alert('Erro', 'Falha de conexão ao publicar comentário.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!postId || !commentId) return;
    const ok = await deleteComment(postId, commentId);
    if (ok) {
      setComments((prev) => {
        const next = prev.filter((c) => c.id !== commentId);
        onCommentCountChange?.(postId, next.length);
        return next;
      });
    }
  };

  const canSend = text.trim().length > 0 && !sending;

  // Altura máxima dinâmica para nunca ficar coberta pelo teclado do celular
  const dynamicSheetStyle =
    Platform.OS === 'web' && viewportHeight
      ? {
          maxHeight: Math.max(260, Math.floor(viewportHeight * 0.86)),
          marginBottom: keyboardInset,
        }
      : null;

  return (
    <Modal visible={visible} animationType="none" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View
          style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(5, 2, 10, 0.68)', opacity: backdropOpacity }]}
        />
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />

        <AnimatedKeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.sheet, dynamicSheetStyle, contentStyle]}
        >
          {/* Alça superior + Cabeçalho */}
          <View style={styles.dragHandle} />
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.title}>Comentários</Text>
              {comments.length > 0 && (
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{comments.length}</Text>
                </View>
              )}
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Fechar comentários"
            >
              <MaterialCommunityIcons name="close" size={22} color={theme.colors.purpleText} />
            </TouchableOpacity>
          </View>

          {/* Lista rolável de comentários */}
          {loadingList ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={theme.colors.accentText} />
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={comments}
              keyExtractor={(item) => item.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="always"
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <MaterialCommunityIcons name="chat-processing-outline" size={34} color={theme.colors.secondary} />
                  <Text style={styles.emptyText}>
                    Nenhum comentário ainda.{'\n'}Seja o primeiro a elogiar este look!
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const isMine = item.userid && item.userid === currentUserId;
                return (
                  <View style={styles.commentCard}>
                    <View style={styles.commentTopRow}>
                      <TouchableOpacity
                        onPress={() => {
                          if (!item.userid) return;
                          onClose?.();
                          onNavigateProfile?.({
                            id: item.userid,
                            username: item.username,
                          });
                        }}
                      >
                        <Text style={styles.commentUser}>@{item.username || 'user'}</Text>
                      </TouchableOpacity>

                      {isMine && (
                        <TouchableOpacity
                          onPress={() => handleDeleteComment(item.id)}
                          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                          accessibilityLabel="Excluir comentário"
                        >
                          <MaterialCommunityIcons name="trash-can-outline" size={16} color={theme.colors.secondary} />
                        </TouchableOpacity>
                      )}
                    </View>
                    <Text style={styles.commentText}>{item.texto}</Text>
                  </View>
                );
              }}
            />
          )}

          {/* Barra de envio contida (100% responsiva — o botão NUNCA sai da tela) */}
          <View style={styles.composerFooter}>
            <View style={styles.composerPill}>
              <TextInput
                ref={inputRef}
                style={styles.input}
                placeholder="Adicione um comentário..."
                placeholderTextColor={theme.colors.secondary}
                value={text}
                onChangeText={setText}
                maxLength={350}
                editable={!sending}
                returnKeyType="send"
                enterKeyHint="send"
                onSubmitEditing={handleSend}
              />

              <Pressable
                onPress={handleSend}
                disabled={!canSend}
                // No navegador mobile/desktop, evita perder o foco do input antes do disparo do clique
                onPointerDown={(e) => {
                  if (canSend) e.preventDefault?.();
                }}
                onMouseDown={(e) => {
                  if (canSend) e.preventDefault?.();
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Enviar comentário"
                style={({ pressed }) => [
                  styles.sendBtn,
                  !canSend && styles.sendBtnDisabled,
                  pressed && canSend && styles.sendBtnPressed,
                ]}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={theme.colors.white} />
                ) : (
                  <MaterialCommunityIcons name="send" size={18} color={theme.colors.white} />
                )}
              </Pressable>
            </View>
          </View>
        </AnimatedKeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    height: '72%',
    maxHeight: '86%',
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: theme.colors.line,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
    overflow: 'hidden',
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.line,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.line,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: theme.colors.ink,
    fontSize: 17,
    fontWeight: '700',
  },
  countBadge: {
    backgroundColor: theme.colors.lilacBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: theme.radius.sm,
  },
  countBadgeText: {
    color: theme.colors.accentText,
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.colors.line,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: {
    flex: 1,
    minHeight: 0,
    width: '100%',
  },
  listContent: {
    paddingVertical: 14,
    gap: 10,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 44,
    paddingHorizontal: 20,
  },
  emptyText: {
    color: theme.colors.secondary,
    textAlign: 'center',
    marginTop: 10,
    fontSize: 14,
    lineHeight: 20,
  },
  commentCard: {
    backgroundColor: theme.colors.paper,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  commentTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  commentUser: {
    color: theme.colors.accentText,
    fontWeight: '700',
    fontSize: 13,
  },
  commentText: {
    color: theme.colors.ink,
    fontSize: 14,
    lineHeight: 20,
  },
  composerFooter: {
    width: '100%',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.line,
  },
  composerPill: {
    width: '100%',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.line,
    paddingLeft: 16,
    paddingRight: 5,
    minHeight: 48,
    overflow: 'hidden',
  },
  input: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    width: '100%',
    color: theme.colors.ink,
    fontSize: 16, // >= 16px evita auto-zoom forçado no iOS Safari
    paddingVertical: 10,
    paddingRight: 8,
    backgroundColor: 'transparent',
    outlineStyle: 'none',
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    flexShrink: 0,
    backgroundColor: theme.colors.purple,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.38,
  },
  sendBtnPressed: {
    transform: [{ scale: 0.94 }],
  },
  });
}
