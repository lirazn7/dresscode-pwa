import React, { useState, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, StatusBar,
  KeyboardAvoidingView, Platform, Alert, ScrollView, ActivityIndicator, Pressable
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import DressCodeLogo from '../components/DressCodeLogo';
import theme from '../theme';

// ── IMPORTAÇÕES DO FIREBASE ────────────────────────────────────────────────
// Importamos o arquivo de conexão que configuramos e os métodos oficiais do Google
import { auth, db } from '../database/firebase';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, getDocs, collection, query, where } from 'firebase/firestore';

const usernameRegex = /^[a-zA-Z0-9._]{3,30}$/;

export default function RegisterScreen({ navigation }) {
  const [nome, setNome]           = useState('');
  const [username, setUsername]   = useState('');
  const [email, setEmail]         = useState('');
  const [password, setPassword]   = useState('');
  const [showPass, setShowPass]   = useState(false);
  const [loading, setLoading]     = useState(false);
  const nomeRef = useRef(null);
  const userRef = useRef(null);
  const emailRef = useRef(null);
  const passRef = useRef(null);

  const handleUsernameChange = (text) => {
    const cleaned = text.replace(/[^a-zA-Z0-9._]/g, '');
    setUsername(cleaned);
  };

  const handleRegister = async () => {
    if (!nome.trim() || !username.trim() || !email.trim() || !password.trim()) {
      Alert.alert('Atenção', 'Por favor, preencha todos os campos.');
      return;
    }

    if (!usernameRegex.test(username.trim())) {
      Alert.alert('Username inválido', 'Use apenas letras, números, ponto ou underline.');
      return;
    }

    setLoading(true);
    const cleanedUsername = username.trim().toLowerCase();
    const cleanedEmail = email.trim().toLowerCase();

    try {
      // VALIDAÇÃO NOSQL: Como o Firestore não tem restrição "Unique" nativa por padrão,
      // nós fazemos uma busca rápida na coleção para ver se o username já existe.
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('username', '==', cleanedUsername));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        setLoading(false);
        Alert.alert('Erro', 'Este Username já está em uso.');
        return;
      }

      // PASSO 1: Criar o usuário no Firebase Authentication (Segurança do Google)
      const userCredential = await createUserWithEmailAndPassword(auth, cleanedEmail, password);
      const user = userCredential.user;

      // PASSO 2: Salvar os dados complementares no Cloud Firestore usando o UID do usuário
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        nome: nome.trim(),
        username: cleanedUsername,
        email: cleanedEmail,
        role: 'user',
        createdAt: new Date().toISOString()
      });

      setLoading(false);
      Alert.alert('Sucesso!', 'Conta criada na infraestrutura do Google Cloud!', [
        { text: 'Login', onPress: () => navigation.navigate('Login') },
      ]);
      
    } catch (error) {
      setLoading(false);
      console.log('Erro do Firebase:', error.code);
      
      // Tratamento amigável de erros do Firebase Auth
      let msg = 'Erro ao criar conta na nuvem.';
      if (error.code === 'auth/email-already-in-use') msg = 'Este e-mail já está cadastrado.';
      if (error.code === 'auth/weak-password') msg = 'A senha deve ter pelo menos 6 caracteres.';
      if (error.code === 'auth/invalid-email') msg = 'Formato de e-mail inválido.';

      Alert.alert('Erro', msg);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.responsiveContainer}>
        <StatusBar barStyle="dark-content" />
        
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            
            <View style={styles.header}>
              <DressCodeLogo size={110} color={theme.colors.purple} showWordmark />
              <Text style={styles.subtitle}>Crie sua conta</Text>
            </View>

            <View style={styles.glassCard}>
              <Pressable style={styles.inputWrapper} onPress={() => nomeRef.current?.focus()}>
                <MaterialCommunityIcons name="account-outline" size={22} color={theme.colors.secondary} />
                <TextInput ref={nomeRef} style={styles.input} placeholder="Nome" placeholderTextColor={theme.colors.secondary} value={nome} onChangeText={setNome} autoComplete="name" returnKeyType="next" onSubmitEditing={() => userRef.current?.focus()} />
              </Pressable>

              <Pressable style={styles.inputWrapper} onPress={() => userRef.current?.focus()}>
                <MaterialCommunityIcons name="at" size={22} color={theme.colors.secondary} />
                <TextInput ref={userRef} style={styles.input} placeholder="Username" placeholderTextColor={theme.colors.secondary} value={username} onChangeText={handleUsernameChange} autoCapitalize="none" autoCorrect={false} autoComplete="username" returnKeyType="next" onSubmitEditing={() => emailRef.current?.focus()} />
              </Pressable>

              <Pressable style={styles.inputWrapper} onPress={() => emailRef.current?.focus()}>
                <MaterialCommunityIcons name="email-outline" size={22} color={theme.colors.secondary} />
                <TextInput ref={emailRef} style={styles.input} placeholder="E-mail" placeholderTextColor={theme.colors.secondary} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" returnKeyType="next" onSubmitEditing={() => passRef.current?.focus()} />
              </Pressable>

              <Pressable style={styles.inputWrapper} onPress={() => passRef.current?.focus()}>
                <MaterialCommunityIcons name="lock-outline" size={22} color={theme.colors.secondary} />
                <TextInput ref={passRef} style={styles.input} placeholder="Senha" placeholderTextColor={theme.colors.secondary} secureTextEntry={!showPass} value={password} onChangeText={setPassword} autoComplete="new-password" returnKeyType="done" onSubmitEditing={handleRegister} />
                <TouchableOpacity onPress={() => setShowPass(!showPass)} style={{ padding: 6 }}>
                  <MaterialCommunityIcons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={22} color={theme.colors.secondary} />
                </TouchableOpacity>
              </Pressable>

              <TouchableOpacity style={[styles.button, loading && styles.buttonDisabled]} onPress={handleRegister} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>CRIAR CONTA</Text>}
              </TouchableOpacity>
            </View>

            <View style={styles.footerContainer}>
              <TouchableOpacity onPress={() => navigation.goBack()}>
                <Text style={styles.mutedText}>Já tem conta? <Text style={styles.linkText}>Login</Text></Text>
              </TouchableOpacity>
            </View>

          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </View>
  );
}

// ... Manter os mesmos Styles originais do seu RegisterScreen.js
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' },
  responsiveContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    backgroundColor: theme.colors.paper,
    position: 'relative',
    overflow: 'hidden',
  },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, paddingTop: Platform.OS === 'web' ? 28 : 80, paddingBottom: 40 },
  header: { alignItems: 'center', marginBottom: 24, width: '100%' },
  subtitle: { color: theme.colors.ink, fontSize: 22, fontWeight: '500', letterSpacing: 1, marginTop: 12 },
  glassCard: { width: '100%', backgroundColor: theme.colors.card, borderColor: theme.colors.line, borderWidth: 1, borderRadius: 16, padding: 24 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.card, borderColor: theme.colors.line, borderWidth: 1, height: 52, borderRadius: 10, paddingHorizontal: 16, marginBottom: 14, cursor: 'text' },
  input: { flex: 1, height: '100%', paddingVertical: 0, color: theme.colors.ink, marginLeft: 12, fontSize: 16, outlineStyle: 'none', backgroundColor: 'transparent' },
  button: { backgroundColor: theme.colors.purple, height: 52, borderRadius: 12, justifyContent: 'center', alignItems: 'center', width: '100%', marginTop: 8 },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: 'bold', letterSpacing: 1 },
  footerContainer: { alignItems: 'center', marginTop: 24 },
  mutedText: { color: theme.colors.secondary, fontSize: 15 },
  linkText: { color: theme.colors.accent, fontSize: 15, fontWeight: 'bold', textDecorationLine: 'underline' }
});
