import React, { useState, useRef, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, StatusBar,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Animated, Dimensions,
  ScrollView, Pressable, Keyboard
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import DressCodeLogo from '../components/DressCodeLogo';
import { useTheme } from '../themeContext';
import { PressFeedback } from '../motion';

import { auth, db, isFirebaseConfigured } from '../database/firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, fetchSignInMethodsForEmail } from 'firebase/auth';
import { doc, setDoc, getDoc, getDocs, collection, query, where } from 'firebase/firestore';
import { handleGoogleSignIn, useGoogleAuthRequest, ensureUsernameMapping } from '../services/authService';

const usernameRegex = /^[a-zA-Z0-9._]{3,30}$/;

export default function LoginScreen({ navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { signIn } = useAuth();
  const [, , promptAsync] = useGoogleAuthRequest();

  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [showLoader, setShowLoader] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nome, setNome] = useState('');
  const [username, setUsername] = useState('');
  const [focusedField, setFocusedField] = useState(null);

  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const regNomeRef = useRef(null);
  const regUsernameRef = useRef(null);
  const regEmailRef = useRef(null);
  const regPasswordRef = useRef(null);

  // Motion do card: translada para o lado e faz fade ao trocar Login/Registro
  const slideAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Motion pós-login: card some, logo desce/aumenta pro centro, depois some e o loader aparece
  const cardOpacity = useRef(new Animated.Value(1)).current;
  const logoTranslateY = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(1)).current;
  const loaderOpacity = useRef(new Animated.Value(0)).current;
  const headerLayoutRef = useRef(null);
  const headerRef = useRef(null);

  const handleHeaderLayout = (e) => {
    headerLayoutRef.current = e.nativeEvent.layout;
  };

  const startWelcomeAnimation = (userData, targetTranslateY) => {
    Animated.parallel([
      Animated.timing(cardOpacity, { toValue: 0, duration: 450, useNativeDriver: true }),
      Animated.timing(logoTranslateY, { toValue: targetTranslateY, duration: 700, useNativeDriver: true }),
      Animated.timing(logoScale, { toValue: 1.7, duration: 700, useNativeDriver: true }),
    ]).start(() => {
      // Segura a logo grande e centralizada por alguns segundos
      setTimeout(() => {
        Animated.timing(logoOpacity, { toValue: 0, duration: 400, useNativeDriver: true }).start(() => {
          setShowLoader(true);
          Animated.timing(loaderOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start(() => {
            setTimeout(() => signIn(userData), 500);
          });
        });
      }, 1400);
    });
  };

  const runWelcomeTransition = (userData) => {
    // Fecha o teclado antes de medir: com ele aberto a viewport encolhe e a
    // posição medida do cabeçalho sai errada, deixando a logo no topo.
    Keyboard.dismiss();
    // Espera a viewport voltar ao tamanho normal e mede a posição real da
    // logo na tela, em vez de usar a medida guardada pelo onLayout.
    setTimeout(() => {
      const screenHeight = Dimensions.get('window').height;
      const animateWith = (pageY, height) => {
        const targetTranslateY = (screenHeight / 2) - (pageY + height / 2);
        startWelcomeAnimation(userData, targetTranslateY);
      };
      if (headerRef.current?.measure) {
        headerRef.current.measure((_x, _y, _width, height, _pageX, pageY) => {
          animateWith(pageY, height);
        });
      } else {
        const layout = headerLayoutRef.current;
        const targetTranslateY = layout
          ? (screenHeight / 2) - (layout.y + layout.height / 2)
          : screenHeight * 0.3;
        startWelcomeAnimation(userData, targetTranslateY);
      }
    }, 350);
  };

  const toggleMode = () => {
    const direction = isRegisterMode ? 1 : -1; // saindo do registro volta pra direita, indo pro registro sai pra esquerda

    Animated.parallel([
      Animated.timing(slideAnim, { toValue: direction * 40, duration: 160, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 0, duration: 160, useNativeDriver: true }),
    ]).start(() => {
      setIsRegisterMode(!isRegisterMode);
      slideAnim.setValue(direction * -40);

      Animated.parallel([
        Animated.timing(slideAnim, { toValue: 0, duration: 220, useNativeDriver: true }),
        Animated.timing(fadeAnim, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    });
  };

  const handleLogin = async () => {
    if (!isFirebaseConfigured) {
      return Alert.alert(
        'Configuração pendente (.env)',
        'Copie seu arquivo .env com FIREBASE_API_KEY (e demais chaves do projeto dressc0de) para a raiz do dresscode-pwa e reinicie o servidor.'
      );
    }
    if (!email.trim() || !password.trim()) {
      return Alert.alert('Atenção', 'Preencha seu e-mail ou @username e a senha.');
    }
    setLoading(true);

    try {
      const rawIdentifier = email.trim().toLowerCase();
      let resolvedEmail = rawIdentifier;

      // Se digitou @username ou um username sem domínio de e-mail, busca o e-mail correspondente no Firestore
      const isEmailFormat = rawIdentifier.includes('@') && !rawIdentifier.startsWith('@') && rawIdentifier.includes('.');
      if (!isEmailFormat) {
        const cleanUsername = rawIdentifier.replace(/^@/, '');
        // A coleção 'users' só pode ser lida por quem já está logado, então
        // o @username é resolvido na coleção pública 'usernames' (uid + e-mail).
        const mappingSnap = await getDoc(doc(db, 'usernames', cleanUsername));
        if (!mappingSnap.exists()) {
          setLoading(false);
          return Alert.alert(
            'Username ainda não vinculado',
            `Não encontramos @${cleanUsername} no login por username. Entra com teu e-mail uma vez para vincular, depois o @username passa a funcionar.`
          );
        }
        const mapping = mappingSnap.data();
        if (!mapping?.email) {
          setLoading(false);
          return Alert.alert('Erro', 'Esta conta não possui um e-mail vinculado para login com senha.');
        }
        resolvedEmail = mapping.email.trim().toLowerCase();
      }

      // Conta criada só com o Google não tem senha no Firebase: avisa antes
      // de tentar o login, em vez do genérico "senha incorretos".
      let signInMethods = [];
      try {
        signInMethods = await fetchSignInMethodsForEmail(auth, resolvedEmail);
      } catch (_) {
        signInMethods = [];
      }
      if (signInMethods.length > 0 && !signInMethods.includes('password')) {
        setLoading(false);
        return Alert.alert(
          'Conta criada com o Google',
          'Essa conta ainda não tem senha, porque foi criada com o Google. Cria uma senha pelo link que eu te mando, ou entra com o Google.',
          [
            { text: 'Criar uma senha', onPress: handleForgotPassword },
            { text: 'Entrar com Google', onPress: handleGoogleLogin },
            { text: 'Cancelar', style: 'cancel' },
          ]
        );
      }

      const userCredential = await signInWithEmailAndPassword(auth, resolvedEmail, password);
      const user = userCredential.user;
      const userDoc = await getDoc(doc(db, 'users', user.uid));

      if (userDoc.exists()) {
        const profile = userDoc.data();
        // Vincula o @username ao e-mail para os próximos logins por username.
        // Melhor esforço: se a regra nova ainda não foi aplicada no Firebase,
        // o login segue normalmente e a vinculação acontece depois.
        try { await ensureUsernameMapping(user.uid, profile.username, profile.email); } catch (_) {}
        runWelcomeTransition({ uid: user.uid, ...profile });
      } else {
        Alert.alert('Erro', 'Perfil não encontrado no banco.');
      }
    } catch (e) {
      console.log(e);
      if (e?.code === 'auth/too-many-requests') {
        Alert.alert('Muitas tentativas', 'Espera um pouco e tenta de novo, ou usa "Esqueceu sua senha?".');
      } else if (e?.code === 'auth/user-disabled') {
        Alert.alert('Conta desativada', 'Essa conta foi desativada. Fala com o suporte do DressCode.');
      } else {
        Alert.alert('Acesso Negado', 'E-mail/@username ou senha incorretos. Se a conta foi criada com o Google, toque em "Esqueceu sua senha?" para criar uma senha.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const userData = await handleGoogleSignIn(promptAsync);
      if (userData) runWelcomeTransition(userData);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = () => {
    navigation.navigate('ForgotPassword');
  };

  const handleRegister = async () => {
    if (!nome.trim() || !username.trim() || !email.trim() || !password.trim()) {
      return Alert.alert('Erro', 'Preencha todos os campos.');
    }
    const cleanedUsername = username.trim().toLowerCase();

    if (!usernameRegex.test(cleanedUsername)) {
      return Alert.alert('Username inválido', 'O username deve ter de 3 a 30 caracteres: letras, números, ponto e underline.');
    }
    setLoading(true);

    try {
      // O @username é único se não existir mapeamento público para ele.
      // A consulta na coleção 'users' só vale depois do login, então aqui
      // ela é só um reforço: se barrar por falta de permissão, ignora.
      const mappingSnap = await getDoc(doc(db, 'usernames', cleanedUsername));
      let taken = mappingSnap.exists();
      if (!taken) {
        try {
          const q = query(collection(db, 'users'), where('username', '==', cleanedUsername));
          const querySnapshot = await getDocs(q);
          taken = !querySnapshot.empty;
        } catch (_) {}
      }

      if (taken) {
        setLoading(false);
        return Alert.alert('Erro', 'Este Username já está em uso.');
      }

      const userCredential = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      const user = userCredential.user;

      const userData = {
        uid: user.uid,
        nome: nome.trim(),
        username: cleanedUsername,
        email: email.trim().toLowerCase(),
        role: 'user',
        createdAt: new Date().toISOString()
      };

      await setDoc(doc(db, 'users', user.uid), userData);
      try { await ensureUsernameMapping(user.uid, cleanedUsername, userData.email); } catch (_) {}

      Alert.alert('Sucesso!', 'Conta criada com sucesso!', [
        { text: 'Fazer Login', onPress: toggleMode }
      ]);
    } catch (e) {
      console.log(e);
      Alert.alert('Erro', 'Falha ao registrar conta.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.responsiveContainer}>
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardView}>
          <ScrollView
            contentContainerStyle={styles.scrollInner}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >

            <Animated.View
              ref={headerRef}
              style={[
                styles.header,
                { transform: [{ translateY: logoTranslateY }, { scale: logoScale }], opacity: logoOpacity }
              ]}
              onLayout={handleHeaderLayout}
            >
              <DressCodeLogo size={120} color={theme.colors.logo} showWordmark />
            </Animated.View>

            <Animated.View style={[styles.card, { opacity: cardOpacity }]}>
              <Animated.View style={{ transform: [{ translateX: slideAnim }], opacity: fadeAnim }}>
                {!isRegisterMode ? (
                  <View style={styles.formContainer}>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>E-mail ou @username</Text>
                    <Pressable
                      style={[styles.inputWrapper, focusedField === 'login-email' && styles.inputWrapperFocused]}
                      onPress={() => emailRef.current?.focus()}
                    >
                      <MaterialCommunityIcons
                        name={email.trim().startsWith('@') ? 'at' : 'account-circle-outline'}
                        size={20}
                        color={focusedField === 'login-email' ? theme.colors.accentText : theme.colors.secondary}
                        style={styles.iconStyle}
                      />
                      <TextInput
                        ref={emailRef}
                        style={styles.input}
                        placeholder="E-mail ou @username"
                        placeholderTextColor={theme.colors.secondary}
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="username"
                        returnKeyType="next"
                        onFocus={() => setFocusedField('login-email')}
                        onBlur={() => setFocusedField((prev) => (prev === 'login-email' ? null : prev))}
                        onSubmitEditing={() => passwordRef.current?.focus()}
                      />
                    </Pressable>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Senha</Text>
                    <Pressable
                      style={[styles.inputWrapper, focusedField === 'login-pass' && styles.inputWrapperFocused]}
                      onPress={() => passwordRef.current?.focus()}
                    >
                      <MaterialCommunityIcons name="lock-outline" size={20} color={focusedField === 'login-pass' ? theme.colors.accentText : theme.colors.secondary} style={styles.iconStyle} />
                      <TextInput
                        ref={passwordRef}
                        style={styles.input}
                        placeholder="Senha"
                        placeholderTextColor={theme.colors.secondary}
                        secureTextEntry={!showPass}
                        value={password}
                        onChangeText={setPassword}
                        autoComplete="current-password"
                        returnKeyType="go"
                        onFocus={() => setFocusedField('login-pass')}
                        onBlur={() => setFocusedField((prev) => (prev === 'login-pass' ? null : prev))}
                        onSubmitEditing={handleLogin}
                      />
                      <TouchableOpacity onPress={() => setShowPass(!showPass)} style={{ padding: 12 }} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                        <MaterialCommunityIcons name={showPass ? "eye-off-outline" : "eye-outline"} size={20} color={theme.colors.secondary} />
                      </TouchableOpacity>
                    </Pressable>
                    </View>
                    <TouchableOpacity onPress={handleForgotPassword} style={{ alignSelf: 'flex-end', paddingVertical: 4 }}>
                      <Text style={styles.forgotText}>Esqueceu sua senha?</Text>
                    </TouchableOpacity>

                    <PressFeedback style={styles.mainBtn} onPress={handleLogin} disabled={loading}>
                      {loading ? <ActivityIndicator color={theme.colors.white} /> : <Text style={styles.btnText}>ENTRAR</Text>}
                    </PressFeedback>

                    <View style={styles.dividerRow}>
                      <View style={styles.dividerLine} />
                      <Text style={styles.dividerLabel}>ou</Text>
                      <View style={styles.dividerLine} />
                    </View>

                    <PressFeedback style={styles.googleBtn} onPress={handleGoogleLogin} disabled={loading}>
                      <MaterialCommunityIcons name="google" size={20} color={theme.colors.purpleText} />
                      <Text style={styles.googleBtnText}>Continuar com Google</Text>
                    </PressFeedback>
                  </View>
                ) : (
                  <View style={styles.formContainer}>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Nome completo</Text>
                    <Pressable
                      style={[styles.inputWrapper, focusedField === 'reg-nome' && styles.inputWrapperFocused]}
                      onPress={() => regNomeRef.current?.focus()}
                    >
                      <MaterialCommunityIcons name="account-outline" size={20} color={focusedField === 'reg-nome' ? theme.colors.accentText : theme.colors.secondary} style={styles.iconStyle} />
                      <TextInput
                        ref={regNomeRef}
                        style={styles.input}
                        placeholder="Nome Completo"
                        placeholderTextColor={theme.colors.secondary}
                        value={nome}
                        onChangeText={setNome}
                        autoComplete="name"
                        returnKeyType="next"
                        onFocus={() => setFocusedField('reg-nome')}
                        onBlur={() => setFocusedField((prev) => (prev === 'reg-nome' ? null : prev))}
                        onSubmitEditing={() => regUsernameRef.current?.focus()}
                      />
                    </Pressable>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Username</Text>
                    <Pressable
                      style={[styles.inputWrapper, focusedField === 'reg-user' && styles.inputWrapperFocused]}
                      onPress={() => regUsernameRef.current?.focus()}
                    >
                      <MaterialCommunityIcons name="at" size={20} color={focusedField === 'reg-user' ? theme.colors.accentText : theme.colors.secondary} style={styles.iconStyle} />
                      <TextInput
                        ref={regUsernameRef}
                        style={styles.input}
                        placeholder="Username"
                        placeholderTextColor={theme.colors.secondary}
                        value={username}
                        onChangeText={(t) => setUsername(t.replace(/[^a-zA-Z0-9._]/g, ''))}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="username"
                        returnKeyType="next"
                        onFocus={() => setFocusedField('reg-user')}
                        onBlur={() => setFocusedField((prev) => (prev === 'reg-user' ? null : prev))}
                        onSubmitEditing={() => regEmailRef.current?.focus()}
                      />
                    </Pressable>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>E-mail</Text>
                    <Pressable
                      style={[styles.inputWrapper, focusedField === 'reg-email' && styles.inputWrapperFocused]}
                      onPress={() => regEmailRef.current?.focus()}
                    >
                      <MaterialCommunityIcons name="email-outline" size={20} color={focusedField === 'reg-email' ? theme.colors.accentText : theme.colors.secondary} style={styles.iconStyle} />
                      <TextInput
                        ref={regEmailRef}
                        style={styles.input}
                        placeholder="E-mail"
                        placeholderTextColor={theme.colors.secondary}
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                        keyboardType="email-address"
                        returnKeyType="next"
                        onFocus={() => setFocusedField('reg-email')}
                        onBlur={() => setFocusedField((prev) => (prev === 'reg-email' ? null : prev))}
                        onSubmitEditing={() => regPasswordRef.current?.focus()}
                      />
                    </Pressable>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Senha</Text>
                    <Pressable
                      style={[styles.inputWrapper, focusedField === 'reg-pass' && styles.inputWrapperFocused]}
                      onPress={() => regPasswordRef.current?.focus()}
                    >
                      <MaterialCommunityIcons name="lock-outline" size={20} color={focusedField === 'reg-pass' ? theme.colors.accentText : theme.colors.secondary} style={styles.iconStyle} />
                      <TextInput
                        ref={regPasswordRef}
                        style={styles.input}
                        placeholder="Senha"
                        placeholderTextColor={theme.colors.secondary}
                        secureTextEntry={!showPass}
                        value={password}
                        onChangeText={setPassword}
                        autoComplete="new-password"
                        returnKeyType="done"
                        onFocus={() => setFocusedField('reg-pass')}
                        onBlur={() => setFocusedField((prev) => (prev === 'reg-pass' ? null : prev))}
                        onSubmitEditing={handleRegister}
                      />
                      <TouchableOpacity onPress={() => setShowPass(!showPass)} style={{ padding: 12 }} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                        <MaterialCommunityIcons name={showPass ? "eye-off-outline" : "eye-outline"} size={20} color={theme.colors.secondary} />
                      </TouchableOpacity>
                    </Pressable>
                    </View>

                    <TouchableOpacity style={styles.mainBtn} onPress={handleRegister} disabled={loading}>
                      {loading ? <ActivityIndicator color={theme.colors.white} /> : <Text style={styles.btnText}>CRIAR CONTA</Text>}
                    </TouchableOpacity>
                  </View>
                )}
              </Animated.View>
            </Animated.View>

            <Animated.View style={[styles.footer, { opacity: cardOpacity }]}>
              <TouchableOpacity onPress={toggleMode} style={{ paddingVertical: 6, paddingHorizontal: 10 }}>
                <Text style={styles.toggleText}>
                  {isRegisterMode ? "Já tem conta? " : "Novo por aqui? "}
                  <Text style={styles.toggleBold}>{isRegisterMode ? "Login" : "Registre-se"}</Text>
                </Text>
              </TouchableOpacity>
            </Animated.View>

          </ScrollView>
        </KeyboardAvoidingView>

        {showLoader && (
          <Animated.View style={[styles.loaderOverlay, { opacity: loaderOpacity }]}>
            <ActivityIndicator size="large" color={theme.colors.accentText} />
          </Animated.View>
        )}
      </View>
    </View>
  );
}

function makeStyles(theme) { return StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' },
  responsiveContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    backgroundColor: theme.colors.paper,
    position: 'relative',
    overflow: 'hidden',
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  keyboardView: {
    flex: 1,
    width: '100%',
  },
  scrollInner: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: 15,
  },
  card: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.line,
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxWidth: 400,
  },
  formContainer: {
    width: '100%',
  },
  fieldGroup: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.secondary,
    marginBottom: 6,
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
  inputWrapperFocused: {
    borderColor: theme.colors.accent,
  },
  iconStyle: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    color: theme.colors.ink,
    fontSize: 16,
    backgroundColor: 'transparent',
    outlineStyle: 'none',
  },
  forgotText: {
    color: theme.colors.accentText,
    fontSize: 13,
    textAlign: 'right',
    marginBottom: 15,
    textDecorationLine: 'underline',
  },
  mainBtn: {
    backgroundColor: theme.colors.purple,
    height: 50,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 5,
  },
  btnText: {
    color: theme.colors.white,
    fontWeight: 'bold',
    fontSize: 15,
    letterSpacing: 1,
  },
  footer: {
    marginTop: 20,
    paddingBottom: 20,
  },
  toggleText: {
    color: theme.colors.secondary,
    fontSize: 14,
  },
  toggleBold: {
    color: theme.colors.accentText,
    fontWeight: 'bold',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: theme.colors.line,
  },
  dividerLabel: {
    color: theme.colors.secondary,
    fontSize: 12,
    marginHorizontal: 12,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.card,
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    gap: 10,
  },
  googleBtnText: {
    color: theme.colors.ink,
    fontWeight: '600',
    fontSize: 14,
  },
});
}
