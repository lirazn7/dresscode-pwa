import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../themeContext';
import { getUserClosetItems } from '../services/closetService';
import { getStylistSuggestion } from '../services/aiService';
import { useReducedMotion, motionTokens, PressFeedback } from '../motion';

const GREETINGS = [
  'Para onde você vai hoje?',
  'Como está pensando em se vestir?',
  'Qual é a ocasião de hoje?',
  'Conta pra mim: clima, plano e vibe do look.',
  'Precisa de ajuda para montar um look?',
  'O que você vai usar hoje?',
  'Tem algum evento especial? Posso sugerir um look!',
  'Frio, calor ou chuva? Vamos montar algo perfeito.',
];

const QUICK_PROMPTS = [
  'Jantar casual à noite',
  'Look de trabalho estiloso',
  'Dia fresco e confortável',
  'Rolê de fim de semana',
];

const SESSION_GREETING_KEY = '@dresscode_stylist_greeting';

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


export default function StylistChat({ currentRouteName }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { user } = useAuth();
  const secureUserId = user?.uid || user?.id;

  const [visible, setVisible] = useState(false);
  const [greeting, setGreeting] = useState(GREETINGS[0]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [closetSummary, setClosetSummary] = useState('');
  const { backdropOpacity, contentStyle } = useModalEnter(visible);

  useEffect(() => {
    const pickGreeting = async () => {
      const stored = await AsyncStorage.getItem(SESSION_GREETING_KEY);
      let next;
      do {
        next = GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
      } while (next === stored && GREETINGS.length > 1);
      await AsyncStorage.setItem(SESSION_GREETING_KEY, next);
      setGreeting(next);
    };
    pickGreeting();
  }, []);

  const openChat = async () => {
    setVisible(true);
    if (secureUserId) {
      const { summary } = await getUserClosetItems(secureUserId);
      setClosetSummary(summary);
    }
  };

  const handleSend = async (presetText) => {
    const raw = typeof presetText === 'string' ? presetText : input;
    const trimmed = raw.trim();
    if (!trimmed || loading || !secureUserId) return;

    const userMsg = { id: Date.now().toString(), role: 'user', content: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    if (typeof presetText !== 'string') setInput('');
    setLoading(true);

    try {
      const history = messages.map((m) => ({ role: m.role, content: m.content }));
      const reply = await getStylistSuggestion(trimmed, closetSummary, history);
      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-ai`, role: 'assistant', content: reply },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-err`,
          role: 'assistant',
          content: 'Desculpe, não consegui gerar uma sugestão agora. Verifique se a chave da IA está configurada ou tente novamente.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (
    !user ||
    currentRouteName === 'CreatePost' ||
    currentRouteName === 'SetUsername' ||
    currentRouteName === 'Settings'
  ) {
    return null;
  }

  return (
    <>
      {/* Wrapper centralizado em 480px garante que o botão da IA fique dentro da moldura do app tanto no Celular quanto no PC */}
      <View style={styles.fabHostFrame} pointerEvents="box-none">
        <View style={styles.fabInnerTrack} pointerEvents="box-none">
          <PressFeedback
            style={styles.fab}
            onPress={openChat}
            accessibilityRole="button"
            accessibilityLabel="Abrir assistente DressCode AI"
          >
            {/* FAB sólido roxo #2E1B69, sem gradiente (mockup aprovado) */}
            <View style={styles.fabGradient}>
              <MaterialCommunityIcons name="star-four-points" size={22} color={theme.colors.white} />
            </View>
          </PressFeedback>
        </View>
      </View>

      <Modal visible={visible} animationType="none" transparent onRequestClose={() => setVisible(false)}>
        <View style={styles.overlay}>
          <Animated.View
            style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(0,0,0,0.6)', opacity: backdropOpacity }]}
          />
          <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setVisible(false)} />

          <Animated.View style={[styles.panel, contentStyle]}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={styles.panelInner}
            >
              <View style={styles.panelHeader}>
                <View style={styles.headerLeft}>
                  {/* Ícone sólido roxo #2E1B69, sem gradiente (mockup aprovado) */}
                  <View style={styles.headerIcon}>
                    <MaterialCommunityIcons name="hanger" size={20} color={theme.colors.white} />
                  </View>
                  <View>
                    <Text style={styles.headerTitle}>DressCode AI</Text>
                    <Text style={styles.headerSub}>Sua stylist pessoal</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => setVisible(false)} style={styles.closeBtn}>
                  <MaterialCommunityIcons name="close" size={24} color={theme.colors.secondary} />
                </TouchableOpacity>
              </View>

              <FlatList
                data={messages}
                keyExtractor={(item) => item.id}
                style={styles.messageList}
                contentContainerStyle={styles.messageListContent}
                keyboardShouldPersistTaps="handled"
                ListHeaderComponent={
                  <View>
                    <View style={styles.greetingBox}>
                      <Text style={styles.greetingText}>{greeting}</Text>
                    </View>
                    {messages.length === 0 && (
                      <View style={styles.quickPromptsWrap}>
                        {QUICK_PROMPTS.map((prompt) => (
                          <TouchableOpacity
                            key={prompt}
                            style={styles.quickChip}
                            onPress={() => handleSend(prompt)}
                            disabled={loading}
                          >
                            <MaterialCommunityIcons name="auto-fix" size={14} color={theme.colors.accentText} />
                            <Text style={styles.quickChipText}>{prompt}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                }
                renderItem={({ item }) => (
                  <View
                    style={[
                      styles.messageBubble,
                      item.role === 'user' ? styles.userBubble : styles.aiBubble,
                    ]}
                  >
                    <Text style={item.role === 'user' ? styles.userText : styles.aiText}>
                      {item.content}
                    </Text>
                  </View>
                )}
                ListFooterComponent={
                  loading ? (
                    <View style={styles.loadingRow}>
                      <ActivityIndicator size="small" color={theme.colors.accentText} />
                      <Text style={styles.loadingText}>Analisando seu closet...</Text>
                    </View>
                  ) : null
                }
              />

              <View style={styles.inputRow}>
                <View style={styles.inputPill}>
                  <TextInput
                    style={styles.input}
                    placeholder="Ex: Está frio, vou jantar ao ar livre..."
                    placeholderTextColor={theme.colors.secondary}
                    value={input}
                    onChangeText={setInput}
                    maxLength={500}
                    editable={!loading}
                    returnKeyType="send"
                    enterKeyHint="send"
                    blurOnSubmit={false}
                    onSubmitEditing={() => handleSend()}
                  />
                  <TouchableOpacity
                    style={[styles.sendBtn, (!input.trim() || loading) && styles.sendBtnDisabled]}
                    onPress={() => handleSend()}
                    onPointerDown={(e) => {
                      if (input.trim() && !loading) e.preventDefault?.();
                    }}
                    onMouseDown={(e) => {
                      if (input.trim() && !loading) e.preventDefault?.();
                    }}
                    disabled={!input.trim() || loading}
                  >
                    <MaterialCommunityIcons name="send" size={18} color={theme.colors.purple} />
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
  fabHostFrame: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 90,
  },
  fabInnerTrack: {
    width: '100%',
    maxWidth: 480,
    flex: 1,
    position: 'relative',
  },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 98,
    borderRadius: 999,
    ...theme.shadows.none,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  // Círculo sólido roxo, 44px, sem gradiente
  fabGradient: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.purple,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'transparent',
  },
  backdrop: { ...StyleSheet.absoluteFillObject },
  panel: {
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    height: '80%',
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: theme.radius.md,
    borderTopRightRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  panelInner: { flex: 1 },
  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.line,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.purple,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { color: theme.colors.ink, fontSize: 16, fontWeight: 'bold' },
  headerSub: { color: theme.colors.secondary, fontSize: 12 },
  closeBtn: { padding: 10, alignItems: 'center', justifyContent: 'center' },
  messageList: { flex: 1 },
  messageListContent: { padding: 16, paddingBottom: 8 },
  greetingBox: {
    backgroundColor: theme.colors.lilacBg,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  greetingText: { color: theme.colors.ink, fontSize: 16, lineHeight: 24 },
  quickPromptsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.lilacBg,
    borderWidth: 1,
    borderColor: theme.colors.line,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  quickChipText: {
    color: theme.colors.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  messageBubble: {
    maxWidth: '88%',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: theme.colors.purple,
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: theme.colors.lilacBg,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  userText: { color: theme.colors.white, fontSize: 15, lineHeight: 21 },
  aiText: { color: theme.colors.ink, fontSize: 15, lineHeight: 22 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  loadingText: { color: theme.colors.secondary, fontSize: 13 },
  inputRow: {
    width: '100%',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
    borderTopWidth: 1,
    borderTopColor: theme.colors.line,
  },
  inputPill: {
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
    paddingVertical: 10,
    paddingRight: 8,
    color: theme.colors.ink,
    fontSize: 16,
    backgroundColor: 'transparent',
    outlineStyle: 'none',
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    flexShrink: 0,
    backgroundColor: theme.colors.accentSoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: { opacity: 0.4 },
  });
}
