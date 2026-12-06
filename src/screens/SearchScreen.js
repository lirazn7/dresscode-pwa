import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View, Text, TextInput, StyleSheet, FlatList, Image,
  TouchableOpacity, SafeAreaView, StatusBar, Alert, Platform, Pressable
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { db } from '../database/firebase';
import { collection, getDocs, query, where, orderBy, limit } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { toggleFollow } from '../services/postService';
import BottomNav from '../components/BottomNav';
import DressCodeLogo from '../components/DressCodeLogo';
import Skeleton from '../components/Skeleton';
import { useTheme } from '../themeContext';
import { PressFeedback } from '../motion';

export default function SearchScreen({ navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { user: currentUser } = useAuth();
  const currentUserId = currentUser?.uid || currentUser?.id;

  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState([]);
  const [suggestedUsers, setSuggestedUsers] = useState([]);
  const [followingMap, setFollowingMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(true);
  const debounceRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Carrega sugestões de perfis da comunidade e quem o usuário já segue
  useEffect(() => {
    const loadInitialCommunity = async () => {
      if (!currentUserId) {
        setLoadingSuggestions(false);
        return;
      }
      try {
        const [usersSnap, followSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), limit(16))),
          getDocs(query(collection(db, 'followers'), where('followerId', '==', currentUserId))),
        ]);

        const fMap = {};
        followSnap.forEach((d) => {
          const tId = d.data().targetId;
          if (tId) fMap[tId] = true;
        });
        setFollowingMap(fMap);

        const list = [];
        usersSnap.forEach((docSnap) => {
          if (docSnap.id !== currentUserId) {
            list.push({ id: docSnap.id, ...docSnap.data() });
          }
        });
        setSuggestedUsers(list);
      } catch (e) {
        console.log('Erro ao carregar sugestões:', e);
      } finally {
        setLoadingSuggestions(false);
      }
    };

    loadInitialCommunity();
  }, [currentUserId]);

  const handleSearch = (text) => {
    setSearchQuery(text);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    const cleanText = text.replace(/^@/, '').trim().toLowerCase();

    if (cleanText.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceRef.current = setTimeout(() => {
      runSearch(cleanText);
    }, 350);
  };

  const runSearch = async (cleanText) => {
    try {
      const usersRef = collection(db, 'users');
      const q = query(
        usersRef,
        where('username', '>=', cleanText),
        where('username', '<=', cleanText + '\uf8ff'),
        orderBy('username'),
        limit(15)
      );

      const querySnapshot = await getDocs(q);
      const userList = [];

      querySnapshot.forEach((docSnap) => {
        if (docSnap.id !== currentUserId) {
          userList.push({ id: docSnap.id, ...docSnap.data() });
        }
      });

      setResults(userList);
    } catch (e) {
      console.log('Erro na busca via Firestore:', e);
      Alert.alert('Erro de Busca', 'Não foi possível completar a consulta.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFollow = async (targetId) => {
    if (!currentUserId) return;
    const wasFollowing = !!followingMap[targetId];
    setFollowingMap((prev) => ({ ...prev, [targetId]: !wasFollowing }));
    const ok = await toggleFollow(currentUserId, targetId);
    if (!ok) {
      setFollowingMap((prev) => ({ ...prev, [targetId]: wasFollowing }));
    }
  };

  const isSearching = searchQuery.replace(/^@/, '').trim().length >= 2;
  const displayedUsers = isSearching ? results : suggestedUsers;

  // Card do usuário: o botão Seguir fica FORA do tocável do card
  // (antes era um TouchableOpacity aninhado e o toque podia abrir o perfil).
  const renderUserItem = ({ item }) => {
    const isFollowing = !!followingMap[item.id];

    return (
      <View style={styles.userCard}>
        <Pressable
          style={styles.userCardPress}
          onPress={() => navigation.navigate('Profile', { profileUser: item, currentUser })}
          accessibilityRole="button"
          accessibilityLabel={`Abrir perfil de @${item.username}`}
        >
          <View style={styles.avatarBorder}>
            {item.avatar_url ? (
              <Image source={{ uri: item.avatar_url }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarFallback}>
                <MaterialCommunityIcons name="account" size={24} color={theme.colors.accentText} />
              </View>
            )}
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.username} numberOfLines={1}>@{item.username}</Text>
            <Text style={styles.nome} numberOfLines={1}>{item.nome || 'Amante de moda'}</Text>
          </View>
        </Pressable>

        <PressFeedback
          style={[styles.followBtn, isFollowing && styles.followingBtn]}
          onPress={() => handleQuickFollow(item.id)}
          accessibilityRole="button"
          accessibilityLabel={isFollowing ? `Deixar de seguir @${item.username}` : `Seguir @${item.username}`}
        >
          <Text style={[styles.followBtnText, isFollowing && styles.followingBtnText]}>
            {isFollowing ? 'Seguindo' : 'Seguir'}
          </Text>
        </PressFeedback>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.responsiveContainer}>
        <StatusBar barStyle="light-content" />

        <View style={styles.header}>
          <View style={styles.topBarBrand}>
            <DressCodeLogo size={44} color="#fff" />
            <Text style={styles.pageTitle}>Busca</Text>
          </View>
          <Pressable style={styles.searchBox} onPress={() => inputRef.current?.focus()}>
            <MaterialCommunityIcons name="magnify" size={22} color={theme.colors.purpleText} style={styles.searchIcon} />
            <TextInput
              ref={inputRef}
              style={styles.searchInput}
              placeholder="Buscar @username..."
              placeholderTextColor={theme.colors.secondary}
              value={searchQuery}
              onChangeText={handleSearch}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => handleSearch('')} style={styles.clearSearchBtn} accessibilityRole="button" accessibilityLabel="Limpar busca">
                <MaterialCommunityIcons name="close-circle" size={20} color={theme.colors.secondary} />
              </TouchableOpacity>
            )}
          </Pressable>
        </View>

        {loading || (!isSearching && loadingSuggestions) ? (
          <View style={styles.skeletonList}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={styles.skeletonRow}>
                <Skeleton width={48} height={48} borderRadius={8} />
                <View style={styles.skeletonRowText}>
                  <Skeleton width="55%" height={14} borderRadius={8} />
                  <Skeleton width="40%" height={12} borderRadius={8} />
                </View>
                <Skeleton width={72} height={44} borderRadius={16} />
              </View>
            ))}
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={displayedUsers}
            keyExtractor={(item) => item.id}
            renderItem={renderUserItem}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={
              displayedUsers.length > 0 ? (
                <Text style={styles.sectionLabel}>
                  {isSearching ? 'Resultados da busca' : 'Sugestões da comunidade'}
                </Text>
              ) : null
            }
            ListEmptyComponent={
              isSearching ? (
                <View style={styles.placeholderState}>
                  <MaterialCommunityIcons name="account-off-outline" size={52} color={theme.colors.secondary} />
                  <Text style={styles.emptyText}>Nenhum perfil encontrado para "{searchQuery}".</Text>
                </View>
              ) : (
                <View style={styles.placeholderState}>
                  <MaterialCommunityIcons name="account-search-outline" size={56} color={theme.colors.secondary} />
                  <Text style={styles.placeholderText}>Digite um @username para encontrar novos estilos.</Text>
                </View>
              )
            }
          />
        )}

        {/* BARRA DE NAVEGAÇÃO PADRONIZADA (TAMANHO VITRINE) */}
        <BottomNav
          activeTab="Search"
          onReselect={() => {
            listRef.current?.scrollToOffset({ offset: 0, animated: true });
            inputRef.current?.focus();
          }}
        />
      </SafeAreaView>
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
  header: {
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'web' ? 16 : (Platform.OS === 'ios' ? 50 : 35),
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.lineDark,
    backgroundColor: theme.colors.purple,
  },
  topBarBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  pageTitle: {
    color: theme.colors.white,
    fontSize: 20,
    fontWeight: '700',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  clearSearchBtn: {
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchIcon: { marginRight: 10 },
  searchInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    color: theme.colors.ink,
    fontSize: 16,
    outlineStyle: 'none',
    backgroundColor: 'transparent',
  },
  sectionLabel: {
    color: theme.colors.secondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 14,
  },
  listContent: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 115 },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    backgroundColor: theme.colors.card,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  userCardPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarBorder: {
    width: 48,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.line,
    overflow: 'hidden',
    marginRight: 14,
    backgroundColor: theme.colors.lilacBg,
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarFallback: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' },
  userInfo: { flex: 1, paddingRight: 10 },
  username: { color: theme.colors.ink, fontSize: 15, fontWeight: 'bold' },
  nome: { color: theme.colors.secondary, fontSize: 13, marginTop: 2 },
  followBtn: {
    backgroundColor: theme.colors.purple,
    paddingHorizontal: 14,
    paddingVertical: 7,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 16,
  },
  followingBtn: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: theme.colors.accent,
  },
  followBtnText: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  followingBtnText: {
    color: theme.colors.accentText,
  },
  emptyText: { color: theme.colors.secondary, textAlign: 'center', marginTop: 14, fontSize: 14 },
  placeholderState: { alignItems: 'center', marginTop: 64, paddingHorizontal: 30 },
  placeholderText: { color: theme.colors.secondary, marginTop: 14, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  skeletonList: { paddingHorizontal: 18, paddingTop: 18, gap: 12 },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: theme.colors.card,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  skeletonRowText: { flex: 1, gap: 8 },
});
}
