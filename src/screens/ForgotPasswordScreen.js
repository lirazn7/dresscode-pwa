import React, { useState, useRef, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, StatusBar,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Pressable, ScrollView
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import DressCodeLogo from '../components/DressCodeLogo';
import { useTheme } from '../themeContext';
import { sendPasswordResetEmail } from 'firebase/auth';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from '../database/firebase';

export default function ForgotPasswordScreen({ navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [email, setEmail] = useState('');
  const [resolvedTargetEmail, setResolvedTargetEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const emailRef = useRef(null);

  const handleSendReset = async () => {
    if (!email.trim()) {
      return Alert.alert('Atenção', 'Digite seu e-mail ou @username cadastrado.');
    }

    setLoading(true);
    try {
      const raw = email.trim().toLowerCase();
      let targetEmail = raw;
      const isEmailFormat = raw.includes('@') && !raw.startsWith('@') && raw.includes('.');

      if (!isEmailFormat) {
        const cleanUser = raw.replace(/^@/, '');
        const snap = await getDocs(query(collection(db, 'users'), where('username', '==', cleanUser)));
        if (snap.empty || !snap.docs[0].data()?.email) {
          setLoading(false);
          return Alert.alert('Não encontrado', `Não encontramos uma conta com @${cleanUser}.`);
        }
        targetEmail = snap.docs[0].data().email.trim().toLowerCase();
      }

      await sendPasswordResetEmail(auth, targetEmail);
      setResolvedTargetEmail(targetEmail);
      setSent(true);
    } catch (error) {
      console.error(error);
      const message = error.code === 'auth/user-not-found'
        ? 'Não encontramos uma conta com este e-mail.'
        : 'Não foi possível enviar o e-mail. Verifique os dados informados.';
      Alert.alert('Erro', message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.responsiveContainer}>
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardView}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
              <MaterialCommunityIcons name="chevron-left" size={28} color={theme.colors.accentText} />
              <Text style={styles.backText}>Voltar</Text>
            </TouchableOpacity>

            <View style={styles.header}>
              <DressCodeLogo size={110} color={theme.colors.logo} showWordmark />
              <Text style={styles.title}>Recuperar senha</Text>
              <Text style={styles.subtitle}>
                {sent
                  ? 'Enviamos um link para redefinir sua senha. Verifique sua caixa de entrada e spam.'
                  : 'Informe o e-mail ou @username da sua conta. Enviaremos um link para criar uma nova senha.'}
              </Text>
            </View>

            {!sent ? (
              <View style={styles.card}>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>E-mail ou @username</Text>
                <Pressable style={styles.inputWrapper} onPress={() => emailRef.current?.focus()}>
                  <MaterialCommunityIcons name="account-circle-outline" size={20} color={theme.colors.secondary} style={styles.iconStyle} />
                  <TextInput
                    ref={emailRef}
                    style={styles.input}
                    placeholder="Seu e-mail ou @username"
                    placeholderTextColor={theme.colors.secondary}
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    returnKeyType="send"
                    onSubmitEditing={handleSendReset}
                  />
                </Pressable>
                </View>

                <TouchableOpacity style={styles.mainBtn} onPress={handleSendReset} disabled={loading}>
                  {loading ? (
                    <ActivityIndicator color={theme.colors.white} />
                  ) : (
                    <Text style={styles.btnText}>ENVIAR LINK DE RECUPERAÇÃO</Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.card}>
                <View style={styles.successIcon}>
                  <MaterialCommunityIcons name="email-check-outline" size={48} color={theme.colors.accentText} />
                </View>
                <Text style={styles.successEmail}>{resolvedTargetEmail || email.trim().toLowerCase()}</Text>
                <Text style={styles.successHint}>
                  Abra o e-mail e clique no link para definir uma nova senha. O link expira em algumas horas.
                </Text>
                <TouchableOpacity style={styles.mainBtn} onPress={() => navigation.navigate('Login')}>
                  <Text style={styles.btnText}>VOLTAR AO LOGIN</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.resendBtn} onPress={() => { setSent(false); handleSendReset(); }}>
                  <Text style={styles.resendText}>Reenviar e-mail</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' },
  responsiveContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    backgroundColor: theme.colors.paper,
    position: 'relative',
    overflow: 'hidden',
  },
  keyboardView: { flex: 1, paddingHorizontal: 20, paddingTop: Platform.OS === 'web' ? 20 : (Platform.OS === 'ios' ? 50 : 30) },
  backBtn: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  backText: { color: theme.colors.accentText, fontSize: 16, marginLeft: 4 },
  header: { alignItems: 'center', marginBottom: 30 },
  title: { color: theme.colors.ink, fontSize: 24, fontWeight: 'bold', marginBottom: 10, marginTop: 12 },
  subtitle: { color: theme.colors.secondary, fontSize: 14, textAlign: 'center', lineHeight: 22, paddingHorizontal: 10 },
  card: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.line,
    borderWidth: 1,
    borderRadius: 16,
    padding: 24,
    width: '100%',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 52,
    marginBottom: 0,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  fieldGroup: {
    marginBottom: 20,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.secondary,
    marginBottom: 6,
  },
  iconStyle: { marginRight: 10 },
  input: { flex: 1, height: '100%', paddingVertical: 0, color: theme.colors.ink, fontSize: 16, outlineStyle: 'none', backgroundColor: 'transparent' },
  mainBtn: {
    backgroundColor: theme.colors.purple,
    height: 50,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: { color: theme.colors.white, fontWeight: 'bold', fontSize: 14, letterSpacing: 0.5 },
  successIcon: { alignItems: 'center', marginBottom: 15 },
  successEmail: { color: theme.colors.accentText, fontSize: 16, fontWeight: 'bold', textAlign: 'center', marginBottom: 12 },
  successHint: { color: theme.colors.secondary, fontSize: 13, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  resendBtn: { marginTop: 16, alignItems: 'center' },
  resendText: { color: theme.colors.secondary, fontSize: 13, textDecorationLine: 'underline' },
  });
}
