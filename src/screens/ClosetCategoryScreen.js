import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, Image, TouchableOpacity, StatusBar, Platform } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import BottomNav from '../components/BottomNav';
import DressCodeLogo from '../components/DressCodeLogo';
import Skeleton from '../components/Skeleton';
import { useTheme } from '../themeContext';

// ── INFRAESTRUTURA DO GOOGLE CLOUD ─────────────────────────────────────────
import { db } from '../database/firebase';
import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';

function ArchiveSkeletonRows({ styles }) {
  return (
    <View style={{ paddingTop: 12 }}>
      {[0, 1, 2, 3].map((key) => (
        <View key={key} style={styles.skeletonRow}>
          <Skeleton width={96} height={96} borderRadius={8} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="60%" height={14} />
            <Skeleton width="40%" height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function ClosetCategoryScreen({ route, navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { category } = route.params;

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  /**
   * 📜 BUSCA NoSQL: FILTRAGEM DE PEÇAS POR COLEÇÃO/CATÁLOGO
   * Realiza o carregamento dos itens cujo 'catalogid' seja o ID deste documento.
   */
  const fetchCategoryItems = async () => {
    if (!category?.id) return;
    setLoading(true);
    try {
      const itemsRef = collection(db, 'catalog_items');
      const q = query(
        itemsRef,
        where('catalogid', '==', category.id),
        orderBy('createdAt', 'desc')
      );

      const querySnapshot = await getDocs(q);
      const fetchedItems = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        fetchedItems.push({
          id: doc.id,
          title: data.legenda || 'Peça do Closet',
          image: data.imageuri,
        });
      });

      setItems(fetchedItems);
    } catch (error) {
      // Erro silencioso: a tela mostra o estado vazio.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategoryItems();
  }, [category?.id]);

  return (
    <View style={styles.outerContainer}>
      <View style={styles.container}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />

      {/* HEADER DINÂMICO */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <MaterialCommunityIcons name="chevron-left" size={28} color={theme.colors.accentText} />
          <Text style={styles.backText}>Voltar</Text>
        </TouchableOpacity>
        <DressCodeLogo size={48} color={theme.colors.logo} />
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={fetchCategoryItems}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <MaterialCommunityIcons name="refresh" size={26} color={theme.colors.purpleText} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ArchiveSkeletonRows styles={styles} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id} // Mapeado para o ID string do Firestore
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.titleArea}>
              <Text style={styles.categoryTitle}>{category.nome}</Text>
              <View style={styles.countBadge}>
                 <Text style={styles.countText}>{items.length} itens guardados</Text>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="hanger" size={60} color={theme.colors.emptyIcon} />
              <Text style={styles.emptyText}>Nenhum item salvo nesta coleção.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.archiveRow}>
              <Image source={{ uri: item.image }} style={styles.archivePhoto} />
              <View style={styles.archiveInfo}>
                <Text style={styles.itemTitle} numberOfLines={1}>{item.title}</Text>
                <Text style={styles.itemSub}>Peça</Text>
              </View>
            </View>
          )}
        />
      )}
        <BottomNav activeTab="Closet" />
      </View>
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
  outerContainer: { flex: 1, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' },
  container: { flex: 1, width: '100%', maxWidth: 480, backgroundColor: theme.colors.paper, position: 'relative', overflow: 'hidden' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: Platform.OS === 'web' ? 16 : (Platform.OS === 'ios' ? 50 : 35), paddingBottom: 12 },
  backBtn: { flexDirection: 'row', alignItems: 'center', padding: 12, marginLeft: -12 },
  backText: { color: theme.colors.accentText, fontSize: 16, marginLeft: 4 },
  refreshBtn: { padding: 12, marginRight: -12 },
  listContent: { paddingBottom: 120, paddingHorizontal: 20 },
  titleArea: { paddingVertical: 20, marginBottom: 10 },
  categoryTitle: { color: theme.colors.purpleText, fontSize: 30, fontWeight: 'bold' },
  countBadge: { marginTop: 5 },
  countText: { color: theme.colors.secondary, fontSize: 12 },

  archiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
    marginBottom: 12,
    overflow: 'hidden',
  },
  archivePhoto: { width: 96, height: 96, resizeMode: 'cover' },
  archiveInfo: { flex: 1, padding: 12, justifyContent: 'center' },
  itemTitle: { color: theme.colors.ink, fontSize: 15, fontWeight: 'bold' },
  itemSub: { color: theme.colors.secondary, fontSize: 12, marginTop: 4 },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginBottom: 12,
  },

  emptyContainer: { alignItems: 'center', justifyContent: 'center', marginTop: 60, paddingHorizontal: 40 },
  emptyText: { color: theme.colors.secondary, fontSize: 14, textAlign: 'center', marginTop: 15 }
  });
}
