import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

/**
 * Intercepta Alert.alert no navegador (react-native-web) para exibir diálogos
 * fiéis à identidade visual roxa/dark do DressCode e disparar os callbacks onPress.
 */
export default function WebAlertBridge() {
  const [dialog, setDialog] = useState(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;

    const originalAlert = Alert.alert;

    Alert.alert = (title, message, buttons) => {
      const normalizedButtons =
        Array.isArray(buttons) && buttons.length > 0
          ? buttons
          : [{ text: 'OK' }];

      setDialog({
        title: title || 'Aviso',
        message: message || '',
        buttons: normalizedButtons,
      });
    };

    return () => {
      Alert.alert = originalAlert;
    };
  }, []);

  if (Platform.OS !== 'web' || !dialog) {
    return null;
  }

  const handlePress = (btn) => {
    setDialog(null);
    if (typeof btn?.onPress === 'function') {
      setTimeout(() => btn.onPress(), 20);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setDialog(null)}>
      <Pressable style={styles.backdrop} onPress={() => setDialog(null)}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation?.()}>
          <Text style={styles.title}>{dialog.title}</Text>
          {dialog.message ? <Text style={styles.message}>{dialog.message}</Text> : null}

          <View style={styles.actions}>
            {dialog.buttons.map((btn, idx) => {
              const isCancel = btn.style === 'cancel';
              const isDestructive = btn.style === 'destructive';
              return (
                <TouchableOpacity
                  key={`${btn.text || 'btn'}-${idx}`}
                  style={[
                    styles.button,
                    isCancel && styles.buttonCancel,
                    isDestructive && styles.buttonDestructive,
                  ]}
                  onPress={() => handlePress(btn)}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      isCancel && styles.buttonCancelText,
                      isDestructive && styles.buttonDestructiveText,
                    ]}
                  >
                    {btn.text || 'OK'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 5, 15, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#160d22',
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(221, 183, 255, 0.18)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
  },
  title: {
    color: '#e5e2e1',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  message: {
    color: '#b5acc0',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 10,
  },
  button: {
    backgroundColor: '#ddb7ff',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    minWidth: 84,
    alignItems: 'center',
  },
  buttonCancel: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  buttonDestructive: {
    backgroundColor: '#ff5c5c',
  },
  buttonText: {
    color: '#4a0080',
    fontWeight: 'bold',
    fontSize: 14,
  },
  buttonCancelText: {
    color: '#e5e2e1',
  },
  buttonDestructiveText: {
    color: '#1a011b',
  },
});
