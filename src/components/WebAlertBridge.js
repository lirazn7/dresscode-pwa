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
import theme from '../theme';

/**
 * Intercepta Alert.alert no navegador (react-native-web) para exibir diálogos
 * fiéis à identidade visual do DressCode e disparar os callbacks onPress.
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
    <Modal visible transparent animationType="slide" onRequestClose={() => setDialog(null)}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setDialog(null)} />
        <View style={styles.sheet}>
          <View style={styles.dragHandle} />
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
    maxHeight: '72%',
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
  title: {
    color: theme.colors.ink,
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  message: {
    color: theme.colors.secondary,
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
    backgroundColor: theme.colors.purple,
    paddingHorizontal: 18,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: theme.radius.md,
    minWidth: 84,
    alignItems: 'center',
  },
  buttonCancel: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  buttonDestructive: {
    backgroundColor: theme.colors.danger,
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  buttonCancelText: {
    color: theme.colors.ink,
  },
  buttonDestructiveText: {
    color: '#fff',
  },
});
