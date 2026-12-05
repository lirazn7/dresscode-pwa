import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Alert, Platform } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

// ── IMPORTAÇÃO DA INFRAESTRUTURA DO GOOGLE CLOUD ───────────────────────────
import { db } from '../database/firebase';
import { collection, getDocs, doc, deleteDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import theme from '../theme';

export default function AdminScreen({ navigation }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  /**
   * 📜 MÉTODO EDUCATIVO: BUSCA COMPLETA NoSQL
   * No Firestore, para listar todos os documentos de uma coleção,
   * nós criamos uma referência da coleção e chamamos 'getDocs'.
   */
  const fetchUsers = async () => {
    setLoading(true);
    try {
      console.log('📡 Buscando lista completa de usuários no Firestore...');
      
      const usersCollectionRef = collection(db, 'users');
      const querySnapshot = await getDocs(usersCollectionRef);
      
      const userList = [];
      querySnapshot.forEach((documento) => {
        // Unimos os dados internos (.data()) com a ID da string alfanumérica do Firestore
        userList.push({ id: documento.id, ...documento.data() });
      });

      setUsers(userList);
    } catch (error) {
      console.error('Erro ao buscar usuários via Google Cloud:', error);
      Alert.alert('Erro', 'Não foi possível carregar a lista de usuários.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) fetchUsers();
    else setLoading(false);
  }, [isAdmin]);

  /**
   * 🗑️ MÉTODO EDUCATIVO: EXCLUSÃO DE DOCUMENTO NoSQL
   * Para apagar, apontamos 'doc()' passando a coleção e a ID exata,
   * e executamos a função assíncrona 'deleteDoc'.
   */
  const handleDeleteUser = (userId, userName) => {
    Alert.alert(
      "Atenção",
      `Deseja realmente excluir o usuário ${userName}?`,
      [
        { text: "Cancelar", style: "cancel" },
        { 
          text: "Excluir", 
          style: "destructive", 
          onPress: async () => {
            try {
              const userDocumentoRef = doc(db, 'users', userId);
              await deleteDoc(userDocumentoRef);
              
              Alert.alert('Sucesso', 'Usuário removido da nuvem NoSQL.');
              fetchUsers(); // Recarrega a lista dinamicamente
            } catch (erroExclusao) {
              console.error('Erro ao deletar:', erroExclusao);
              Alert.alert('Erro', 'Não foi possível excluir o usuário.');
            }
          } 
        }
      ]
    );
  };

  const renderUserItem = ({ item }) => (
    <View style={styles.userCard}>
      <View style={styles.userInfo}>
        <Text style={styles.userName}>{item.nome || 'Usuário Sem Nome'}</Text>
        <Text style={styles.userSub}>@{item.username || 'sem_user'} | {item.email}</Text>
        <Text style={styles.userId}>ID Google: {item.id}</Text>
      </View>
      
      {/* Botão de excluir para o Admin */}
      <TouchableOpacity onPress={() => handleDeleteUser(item.id, item.nome)}>
        <MaterialCommunityIcons name="trash-can-outline" size={24} color="#ff5c5c" />
      </TouchableOpacity>
    </View>
  );

  if (!isAdmin) {
    return (
      <View style={styles.container}>
        <View style={[styles.responsiveContainer, styles.deniedContainer]}>
          <MaterialCommunityIcons name="shield-lock-outline" size={48} color="#ff5c5c" />
          <Text style={styles.deniedText}>Acesso restrito a administradores.</Text>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.deniedBtn}>
            <Text style={styles.deniedBtnText}>Voltar</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.responsiveContainer}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <MaterialCommunityIcons name="arrow-left" size={28} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Painel do Administrador</Text>
          <TouchableOpacity onPress={fetchUsers}>
            <MaterialCommunityIcons name="refresh" size={26} color={theme.colors.lilac} />
          </TouchableOpacity>
        </View>

        <View style={styles.statsBar}>
          <Text style={styles.statsText}>Total de Usuários Cadastrados: {users.length}</Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={theme.colors.accent} style={{ marginTop: 50 }} />
        ) : (
          <FlatList
            data={users}
            keyExtractor={(item) => item.id} // Ajustado para ler as chaves string nativas do Firebase
            renderItem={renderUserItem}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={styles.empty}>Nenhum usuário encontrado no Google Cloud.</Text>}
          />
        )}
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
  deniedContainer: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 30 },
  deniedText: { color: theme.colors.secondary, fontSize: 15, textAlign: 'center', marginTop: 15, marginBottom: 25 },
  deniedBtn: { backgroundColor: theme.colors.purple, paddingHorizontal: 25, paddingVertical: 12, borderRadius: 12 },
  deniedBtnText: { color: '#fff', fontWeight: 'bold' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: Platform.OS === 'web' ? 18 : 50, paddingBottom: 18, backgroundColor: theme.colors.purple },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  statsBar: { backgroundColor: theme.colors.lilacBg, padding: 10, alignItems: 'center' },
  statsText: { color: theme.colors.purple, fontWeight: 'bold' },
  list: { padding: 15 },
  userCard: {
    flexDirection: 'row',
    backgroundColor: theme.colors.card,
    padding: 15,
    borderRadius: 16,
    marginBottom: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  userInfo: { flex: 1 },
  userName: { color: theme.colors.ink, fontSize: 16, fontWeight: 'bold' },
  userSub: { color: theme.colors.secondary, fontSize: 13 },
  userId: { color: theme.colors.accent, fontSize: 11, marginTop: 4 },
  empty: { color: theme.colors.secondary, textAlign: 'center', marginTop: 50 }
});
