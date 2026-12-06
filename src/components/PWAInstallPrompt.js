import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import theme from '../theme';

const DISMISSED_KEY = 'dresscode_pwa_banner_dismissed';

export default function PWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [visible, setVisible] = useState(false);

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
    <Modal visible transparent animationType="slide" onRequestClose={handleDismiss}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={handleDismiss} />
        <View style={styles.sheet}>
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
            <MaterialCommunityIcons name="cellphone-arrow-down" size={24} color={theme.colors.accent} />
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
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 2, 10, 0.68)',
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
    color: '#fff',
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
