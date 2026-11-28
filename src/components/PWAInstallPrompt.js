import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';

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
    <View style={styles.wrapper} pointerEvents="box-none">
      <View style={styles.banner}>
        <View style={styles.left}>
          <MaterialCommunityIcons name="cellphone-arrow-down" size={20} color="#ddb7ff" />
          <Text style={styles.text} numberOfLines={1}>
            Instale o DressCode na tela inicial
          </Text>
        </View>

        <View style={styles.right}>
          <TouchableOpacity onPress={handleInstall} activeOpacity={0.85}>
            <LinearGradient colors={['#ba7ef4', '#4b0082']} style={styles.installBtn}>
              <Text style={styles.installText}>Instalar</Text>
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleDismiss} style={styles.closeBtn}>
            <MaterialCommunityIcons name="close" size={18} color="#978d9d" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'fixed',
    top: 10,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 9999,
    paddingHorizontal: 12,
  },
  banner: {
    width: '100%',
    maxWidth: 456,
    backgroundColor: 'rgba(22, 13, 34, 0.96)',
    borderRadius: 999,
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 10,
    borderWidth: 1,
    borderColor: 'rgba(221, 183, 255, 0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  text: {
    color: '#e5e2e1',
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  installBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  installText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  closeBtn: {
    padding: 4,
  },
});
