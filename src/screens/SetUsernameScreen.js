import React, { useState, useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, StatusBar } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import DressCodeLogo from '../components/DressCodeLogo';
import { useTheme } from '../themeContext';
import { useAuth } from '../contexts/AuthContext';
import { useRoute } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ── IMPORTAÇÃO DA INFRAESTRUTURA DO GOOGLE CLOUD ───────────────────────────
import { db } from '../database/firebase';
import { collection, query, where, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { ensureUsernameMapping } from '../services/authService';

export default function SetUsernameScreen({ navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const route = useRoute();
  const { user } = route.params; // Resgata o usuário vindo da tela de registro
  const secureUserId = user?.uid || user?.id; // Garante o ID correto do Firebase Auth
  const { signOut } = useAuth();

  // Saída da tela: não há rota de Login dentro do AppStack, então sair é
  // encerrar a sessão — o Routes troca para o AuthStack (Login) sozinho.
  const handleBackToLogin = async () => {
    await signOut();
  };

  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);

  /**
   * 📜 MÉTODO EDUCATIVO: VALIDAÇÃO E ESCRITA NOSQL
   * 1. Varre a coleção 'users' para verificar se o username já está em uso.
   * 2. Atualiza o documento específico do usuário usando 'updateDoc'.
   */
  const handleSave = async () => {
    // Validação básica de tamanho mínimo
    if (username.length < 3) {
      Alert.alert('Erro', 'Username muito curto. Escolha pelo menos 3 caracteres.');
      return;
    }

    setLoading(true);
    try {
      const finalUsername = username.trim().toLowerCase();

      // 🔍 PASSO 1: Verificar se o username já existe no banco de dados NoSQL
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('username', '==', finalUsername));
      const querySnapshot = await getDocs(q);

      // Se a busca retornar qualquer documento, significa que o nome já está ocupado
      if (!querySnapshot.empty) {
        setLoading(false);
        Alert.alert('Atenção', 'Este @username já está sendo usado por outro amante da moda.');
        return;
      }

      // 💾 PASSO 2: Salvar o username no documento do usuário logado no Firestore
      const userDocRef = doc(db, 'users', secureUserId);
      await updateDoc(userDocRef, {
        username: finalUsername
      });

      // Move o mapeamento público de @username: apaga o antigo e cria o novo.
      try {
        const oldUsername = (user?.username || '').trim().toLowerCase();
        if (oldUsername && oldUsername !== finalUsername) {
          await deleteDoc(doc(db, 'usernames', oldUsername));
        }
        await ensureUsernameMapping(secureUserId, finalUsername, user?.email);
      } catch (_) {}

      // 📱 PASSO 3: Atualizar a sessão local do telemóvel
      const updatedUser = { ...user, username: finalUsername };
      await AsyncStorage.setItem('@dresscode_session', JSON.stringify(updatedUser));
      
      setLoading(false);
      
      // Avança para a Vitrine substituindo a rota no histórico de navegação
      navigation.replace('Vitrine', { user: updatedUser });

    } catch (error) {
      setLoading(false);
      console.log('❌ Erro crítico ao definir username:', error);
      Alert.alert('Erro', 'Ocorreu um problema de conexão ao salvar seu perfil.');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.responsiveContainer}>
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />
        <View style={styles.inner}>
          <TouchableOpacity style={styles.backBtn} onPress={handleBackToLogin}>
            <MaterialCommunityIcons name="chevron-left" size={28} color={theme.colors.accentText} />
            <Text style={styles.backText}>Voltar</Text>
          </TouchableOpacity>

          {/* Renderiza a logo do projeto DressCode */}
          <DressCodeLogo size={110} color={theme.colors.logo} showWordmark />

          <Text style={styles.title}>Escolha seu @username</Text>
          <Text style={styles.subtitle}>
            É o seu identificador no DressCode: aparece no seu perfil e também serve para entrar na sua conta.
          </Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Username</Text>
          <View style={styles.inputWrapper}>
            <MaterialCommunityIcons name="at" size={24} color={theme.colors.secondary} />
            <TextInput
              style={styles.input}
              placeholder="seu.username"
              placeholderTextColor={theme.colors.secondary}
              value={username}
              // Filtro por Expressão Regular para proibir espaços ou caracteres inválidos em usernames
              onChangeText={(t) => setUsername(t.replace(/[^a-zA-Z0-9._]/g, ''))}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={handleSave}
            />
          </View>
          </View>

          <TouchableOpacity style={styles.button} onPress={handleSave} disabled={loading}>
            {loading ? (
              <ActivityIndicator color={theme.colors.white} />
            ) : (
              <Text style={styles.buttonText}>SALVAR E ENTRAR</Text>
            )}
          </TouchableOpacity>
        </View>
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
  inner: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
  backBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingVertical: 8, marginBottom: 8 },
  backText: { color: theme.colors.accentText, fontSize: 16, marginLeft: 4 },
  title: { fontSize: 22, color: theme.colors.ink, fontWeight: 'bold', marginBottom: 8, marginTop: 12 },
  subtitle: { fontSize: 14, color: theme.colors.secondary, textAlign: 'center', lineHeight: 22, marginBottom: 20, paddingHorizontal: 10 },
  fieldGroup: { width: '100%', marginBottom: 20 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: theme.colors.secondary, marginBottom: 6 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.card, height: 52, borderRadius: 12, paddingHorizontal: 20, width: '100%', marginBottom: 0, borderWidth: 1, borderColor: theme.colors.line },
  input: { flex: 1, height: '100%', paddingVertical: 0, color: theme.colors.ink, marginLeft: 10, fontSize: 16, outlineStyle: 'none', backgroundColor: 'transparent' },
  button: { backgroundColor: theme.colors.purple, height: 52, borderRadius: 12, width: '100%', justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: theme.colors.white, fontWeight: 'bold' }
  });
}
