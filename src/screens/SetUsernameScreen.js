import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import DressCodeLogo from '../components/DressCodeLogo';
import theme from '../theme';
import { useRoute } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ── IMPORTAÇÃO DA INFRAESTRUTURA DO GOOGLE CLOUD ───────────────────────────
import { db } from '../database/firebase';
import { collection, query, where, getDocs, doc, updateDoc } from 'firebase/firestore';

export default function SetUsernameScreen({ navigation }) {
  const route = useRoute();
  const { user } = route.params; // Resgata o usuário vindo da tela de registro
  const secureUserId = user?.uid || user?.id; // Garante o ID correto do Firebase Auth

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
        <View style={styles.inner}>
          {/* Renderiza a logo do projeto DressCode */}
          <DressCodeLogo size={110} color={theme.colors.purple} showWordmark />
          
          <Text style={styles.title}>Escolha seu @username</Text>
          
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
          
          <TouchableOpacity style={styles.button} onPress={handleSave} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>SALVAR E ENTRAR</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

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
  inner: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
  title: { fontSize: 22, color: theme.colors.ink, fontWeight: 'bold', marginBottom: 20, marginTop: 12 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.card, height: 52, borderRadius: 12, paddingHorizontal: 20, width: '100%', marginBottom: 20, borderWidth: 1, borderColor: theme.colors.line },
  input: { flex: 1, height: '100%', paddingVertical: 0, color: theme.colors.ink, marginLeft: 10, fontSize: 16, outlineStyle: 'none', backgroundColor: 'transparent' },
  button: { backgroundColor: theme.colors.purple, height: 52, borderRadius: 12, width: '100%', justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: 'bold' }
});
