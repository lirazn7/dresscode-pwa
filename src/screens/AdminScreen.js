import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, Platform, StatusBar } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Skeleton from '../components/Skeleton';

// ── IMPORTAÇÃO DA INFRAESTRUTURA DO GOOGLE CLOUD ───────────────────────────
import { db } from '../database/firebase';
import { collection, getDocs, doc, deleteDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../themeContext';

export default function AdminScreen({ navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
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
      </View>

      {/* Botão de excluir para o Admin */}
      <TouchableOpacity
        onPress={() => handleDeleteUser(item.id, item.nome)}
        style={styles.deleteBtn}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        accessibilityLabel="Excluir usuário"
        accessibilityRole="button"
      >
        <MaterialCommunityIcons name="trash-can-outline" size={24} color={theme.colors.danger} />
      </TouchableOpacity>
    </View>
  );

  if (!isAdmin) {
    return (
      <View style={styles.container}>
        <View style={[styles.responsiveContainer, styles.deniedContainer]}>
          <MaterialCommunityIcons name="shield-lock-outline" size={48} color={theme.colors.danger} />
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
        <StatusBar barStyle="light-content" />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Voltar">
            <MaterialCommunityIcons name="chevron-left" size={28} color={theme.colors.white} />
            <Text style={styles.backText}>Voltar</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Painel do Administrador</Text>
          <TouchableOpacity
            onPress={fetchUsers}
            style={styles.refreshBtn}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityLabel="Atualizar lista de usuários"
          >
            <MaterialCommunityIcons name="refresh" size={26} color={theme.colors.lilac} />
          </TouchableOpacity>
        </View>

        <View style={styles.statsBar}>
          <Text style={styles.statsText}>Total de Usuários Cadastrados: {users.length}</Text>
        </View>

        {loading ? (
          <View style={styles.skeletonList}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={styles.skeletonRow}>
                <Skeleton width={44} height={44} borderRadius={8} />
                <View style={styles.skeletonTextCol}>
                  <Skeleton width="70%" height={14} />
                  <Skeleton width="45%" height={12} />
                </View>
              </View>
            ))}
          </View>
        ) : (
          <FlatList
            data={users}
            keyExtractor={(item) => item.id} // Ajustado para ler as chaves string nativas do Firebase
            renderItem={renderUserItem}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={styles.empty}>Nenhum usuário encontrado.</Text>}
          />
        )}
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
  deniedContainer: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 30 },
  deniedText: { color: theme.colors.secondary, fontSize: 15, textAlign: 'center', marginTop: 15, marginBottom: 25 },
  deniedBtn: { backgroundColor: theme.colors.purple, paddingHorizontal: 25, paddingVertical: 12, borderRadius: theme.radius.md },
  deniedBtnText: { color: theme.colors.white, fontWeight: 'bold' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: Platform.OS === 'web' ? 18 : 50, paddingBottom: 18, backgroundColor: theme.colors.purple },
  backBtn: { flexDirection: 'row', alignItems: 'center', minHeight: 44, minWidth: 44 },
  backText: { color: theme.colors.white, fontSize: 16, marginLeft: 4 },
  refreshBtn: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { color: theme.colors.white, fontSize: 18, fontWeight: 'bold', flex: 1, textAlign: 'center' },
  statsBar: { backgroundColor: theme.colors.lilacBg, padding: 10, alignItems: 'center' },
  statsText: { color: theme.colors.purpleText, fontWeight: 'bold' },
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
  deleteBtn: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  skeletonList: { padding: 15, gap: 10 },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.colors.card,
    padding: 15,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  skeletonTextCol: { flex: 1, gap: 8 },
  empty: { color: theme.colors.secondary, textAlign: 'center', marginTop: 50 }
  });
}
