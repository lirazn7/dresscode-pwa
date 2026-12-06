import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTheme } from '../themeContext';
import { useReducedMotion, motionTokens } from '../motion';

/**
 * Intercepta Alert.alert no navegador (react-native-web) para exibir diálogos
 * fiéis à identidade visual do DressCode e disparar os callbacks onPress.
 */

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

export default function WebAlertBridge() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [dialog, setDialog] = useState(null);
  const { backdropOpacity, contentStyle } = useModalEnter(!!dialog);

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
    <Modal visible transparent animationType="none" onRequestClose={() => setDialog(null)}>
      <View style={styles.overlay}>
        <Animated.View
          style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(5, 2, 10, 0.68)', opacity: backdropOpacity }]}
        />
        <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setDialog(null)} />
        <Animated.View style={[styles.sheet, contentStyle]}>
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
    backgroundColor: theme.colors.dangerBg,
  },
  buttonText: {
    color: theme.colors.white,
    fontWeight: 'bold',
    fontSize: 14,
  },
  buttonCancelText: {
    color: theme.colors.ink,
  },
  buttonDestructiveText: {
    color: theme.colors.white,
  },
  });
}
