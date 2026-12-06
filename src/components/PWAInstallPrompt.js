import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../themeContext';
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

const DISMISSED_KEY = 'dresscode_pwa_banner_dismissed';

export default function PWAInstallPrompt() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [visible, setVisible] = useState(false);
  const { backdropOpacity, contentStyle } = useModalEnter(visible && !!deferredPrompt);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true;

    if (isStandalone || sessionStorage.getItem(DISMISSED_KEY) === '1') {
      return undefined;
    }

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setVisible(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  if (Platform.OS !== 'web' || !visible || !deferredPrompt) {
    return null;
  }

  const handleInstall = async () => {
    try {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } catch (_) {
      // ignora cancelamento
    } finally {
      setDeferredPrompt(null);
      setVisible(false);
    }
  };

  const handleDismiss = () => {
    sessionStorage.setItem(DISMISSED_KEY, '1');
    setVisible(false);
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={handleDismiss}>
      <View style={styles.overlay}>
        <Animated.View
          style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(5, 2, 10, 0.68)', opacity: backdropOpacity }]}
        />
        <Pressable style={StyleSheet.absoluteFillObject} onPress={handleDismiss} />
        <Animated.View style={[styles.sheet, contentStyle]}>
          <View style={styles.dragHandle} />
          <View style={styles.header}>
            <Text style={styles.title}>Instale o DressCode</Text>
            <TouchableOpacity
              onPress={handleDismiss}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Fechar convite de instalação"
            >
              <MaterialCommunityIcons name="close" size={20} color={theme.colors.secondary} />
            </TouchableOpacity>
          </View>
          <View style={styles.body}>
            <MaterialCommunityIcons name="cellphone-arrow-down" size={24} color={theme.colors.accentText} />
            <Text style={styles.text}>
              Adicione o DressCode à tela inicial para abrir o app como instalado, sem passar pelo navegador.
            </Text>
          </View>
          <View style={styles.actions}>
            <TouchableOpacity
              onPress={handleInstall}
              style={styles.installBtn}
              accessibilityRole="button"
              accessibilityLabel="Instalar o DressCode"
            >
              <Text style={styles.installText}>Instalar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleDismiss}
              style={styles.dismissBtn}
              accessibilityLabel="Agora não"
            >
              <Text style={styles.dismissText}>Agora não</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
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
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: theme.colors.line,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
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
  title: {
    color: theme.colors.ink,
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.line,
    justifyContent: 'center',
    alignItems: 'center',
  },
  body: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 16,
  },
  text: {
    color: theme.colors.secondary,
    fontSize: 14,
    lineHeight: 20,
    flex: 1,
  },
  actions: {
    gap: 4,
  },
  installBtn: {
    backgroundColor: theme.colors.purple,
    minHeight: 44,
    borderRadius: theme.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  installText: {
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: 'bold',
  },
  dismissBtn: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dismissText: {
    color: theme.colors.secondary,
    fontSize: 14,
    fontWeight: '700',
  },
  });
}
