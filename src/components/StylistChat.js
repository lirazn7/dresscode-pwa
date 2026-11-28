import React, { useState, useEffect, useRef } from 'react';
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
  Dimensions,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../contexts/AuthContext';
import { getUserClosetItems } from '../services/closetService';
import { getStylistSuggestion } from '../services/aiService';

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

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

function TypingGreeting({ text }) {
  const [displayed, setDisplayed] = useState('');
  const [showCursor, setShowCursor] = useState(true);

  useEffect(() => {
    setDisplayed('');
    let index = 0;
    const typeInterval = setInterval(() => {
      index += 1;
      setDisplayed(text.slice(0, index));
      if (index >= text.length) clearInterval(typeInterval);
    }, 45);
    return () => clearInterval(typeInterval);
  }, [text]);

  useEffect(() => {
    const blink = setInterval(() => setShowCursor((v) => !v), 530);
    return () => clearInterval(blink);
  }, []);

  return (
    <Text style={styles.greetingText}>
      {displayed}
      {displayed.length < text.length || showCursor ? '|' : ''}
    </Text>
  );
}

export default function StylistChat({ currentRouteName }) {
  const { user } = useAuth();
  const secureUserId = user?.uid || user?.id;

  const [visible, setVisible] = useState(false);
  const [greeting, setGreeting] = useState(GREETINGS[0]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [closetSummary, setClosetSummary] = useState('');
  const slideAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;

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

  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: visible ? 0 : SCREEN_HEIGHT,
      useNativeDriver: true,
      tension: 65,
      friction: 11,
    }).start();
  }, [visible, slideAnim]);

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
          <TouchableOpacity
            style={styles.fab}
            onPress={openChat}
            activeOpacity={0.88}
            accessibilityRole="button"
            accessibilityLabel="Abrir assistente DressCode AI"
          >
            <LinearGradient colors={['#c88ff8', '#5b0e99']} style={styles.fabGradient}>
              <MaterialCommunityIcons name="star-four-points" size={22} color="#fff" />
              <Text style={styles.fabLabel}>AI</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>

      <Modal visible={visible} animationType="none" transparent onRequestClose={() => setVisible(false)}>
        <View style={styles.overlay}>
          <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setVisible(false)} />

          <Animated.View style={[styles.panel, { transform: [{ translateY: slideAnim }] }]}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={styles.panelInner}
            >
              <View style={styles.panelHeader}>
                <View style={styles.headerLeft}>
                  <LinearGradient colors={['#ba7ef4', '#4b0082']} style={styles.headerIcon}>
                    <MaterialCommunityIcons name="hanger" size={20} color="#fff" />
                  </LinearGradient>
                  <View>
                    <Text style={styles.headerTitle}>DressCode AI</Text>
                    <Text style={styles.headerSub}>Sua stylist pessoal</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => setVisible(false)} style={styles.closeBtn}>
                  <MaterialCommunityIcons name="close" size={24} color="#978d9d" />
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
                      <TypingGreeting text={greeting} />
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
                            <MaterialCommunityIcons name="auto-fix" size={14} color="#ddb7ff" />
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
                      <ActivityIndicator size="small" color="#ba7ef4" />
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
                    placeholderTextColor="#978d9d"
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
                    <MaterialCommunityIcons name="send" size={18} color="#4a0080" />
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

const styles = StyleSheet.create({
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
    elevation: 10,
    shadowColor: '#ba7ef4',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    cursor: 'pointer',
  },
  fabGradient: {
    height: 48,
    paddingHorizontal: 15,
    borderRadius: 999,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderColor: 'rgba(221, 183, 255, 0.35)',
  },
  fabLabel: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  backdrop: { ...StyleSheet.absoluteFillObject },
  panel: {
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    height: '80%',
    backgroundColor: '#160d22',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(221,183,255,0.14)',
  },
  panelInner: { flex: 1 },
  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { color: '#e5e2e1', fontSize: 16, fontWeight: 'bold' },
  headerSub: { color: '#978d9d', fontSize: 12 },
  closeBtn: { padding: 6, cursor: 'pointer' },
  messageList: { flex: 1 },
  messageListContent: { padding: 16, paddingBottom: 8 },
  greetingBox: {
    backgroundColor: 'rgba(186,126,244,0.08)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(186,126,244,0.15)',
  },
  greetingText: { color: '#ddb7ff', fontSize: 16, lineHeight: 24, fontStyle: 'italic' },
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
    backgroundColor: 'rgba(186, 126, 244, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(221, 183, 255, 0.22)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    cursor: 'pointer',
  },
  quickChipText: {
    color: '#e5e2e1',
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
    backgroundColor: '#ba7ef4',
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#131313',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  userText: { color: '#160d22', fontSize: 15, lineHeight: 21 },
  aiText: { color: '#e5e2e1', fontSize: 15, lineHeight: 22 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  loadingText: { color: '#978d9d', fontSize: 13 },
  inputRow: {
    width: '100%',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  inputPill: {
    width: '100%',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10081a',
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(221, 183, 255, 0.22)',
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
    color: '#e5e2e1',
    fontSize: 16,
    backgroundColor: 'transparent',
    outlineStyle: 'none',
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    flexShrink: 0,
    backgroundColor: '#ddb7ff',
    justifyContent: 'center',
    alignItems: 'center',
    cursor: 'pointer',
  },
  sendBtnDisabled: { opacity: 0.4 },
});
