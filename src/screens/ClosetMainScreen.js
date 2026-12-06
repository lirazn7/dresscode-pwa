import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  StatusBar, SafeAreaView
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import BottomNav from '../components/BottomNav';
import Skeleton from '../components/Skeleton';
import { useTheme } from '../themeContext';

// ── INFRAESTRUTURA DO GOOGLE CLOUD ─────────────────────────────────────────
import { db } from '../database/firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';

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

export default function ClosetMainScreen({ navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { user } = useAuth();
  const secureUserId = user?.uid || user?.id;

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  /**
   * 📜 MÉTODO NoSQL: captura dinâmica de categorias
   * Coleta as coleções de estilos criadas pelo próprio usuário logado no Firestore.
   */
  const fetchClosetCategories = async () => {
    if (!secureUserId) return;
    setLoading(true);
    try {
      const catalogsRef = collection(db, 'catalogs');
      const q = query(catalogsRef, where('userid', '==', secureUserId));
      const querySnapshot = await getDocs(q);

      const fetchedCategories = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        fetchedCategories.push({
          id: doc.id,
          nome: data.nome,
          emoji: data.emoji || '✨',
        });
      });

      setCategories(fetchedCategories);
    } catch (error) {
      // Erro silencioso: a tela mostra o estado vazio.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClosetCategories();
  }, [secureUserId]);

  return (
    <View style={styles.outerContainer}>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

        {/* HEADER — papel, título roxo, sem imagem/gradiente */}
        <View style={styles.headerHero}>
          <View style={styles.heroTextContainer}>
            <Text style={styles.heroTitle}>Meu Closet</Text>
            <Text style={styles.heroSubtitle}>Curadoria Pessoal</Text>
          </View>
          <TouchableOpacity
            style={styles.addBtnFloating}
            onPress={() => navigation.navigate('ClosetScreen')} // Atalho dinâmico para gerenciar/criar novas abas
          >
            <MaterialCommunityIcons name="plus" size={30} color={theme.colors.white} />
          </TouchableOpacity>
        </View>

        {/* Seção de categorias (lista-arquivo) */}
        <View style={styles.sectionHeader}>
          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>Categorias</Text>
          <View style={styles.divider} />
        </View>

        {loading ? (
          <ArchiveSkeletonRows styles={styles} />
        ) : (
          <View style={styles.listContainer}>
            {categories.map((cat) => (
              <TouchableOpacity
                key={cat.id}
                style={styles.archiveRow}
                onPress={() => navigation.navigate('ClosetCategory', { category: cat })}
              >
                <View style={styles.archiveThumb}>
                  <Text style={styles.archiveEmoji}>{cat.emoji}</Text>
                </View>
                <View style={styles.archiveInfo}>
                  <Text style={styles.archiveName} numberOfLines={1}>{cat.nome}</Text>
                  <Text style={styles.archiveMeta}>Ver coleção</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.accentText} />
              </TouchableOpacity>
            ))}

            {/* LINHA-ARQUIVO (Peças Individuais / Inventário de Estações) */}
            <TouchableOpacity
              style={styles.archiveRow}
              onPress={() => navigation.navigate('ClosetScreen')}
            >
              <View style={styles.archiveThumb}>
                <MaterialCommunityIcons name="hanger" size={28} color={theme.colors.accentText} />
              </View>
              <View style={styles.archiveInfo}>
                <Text style={styles.archiveName}>Peças Individuais</Text>
                <Text style={styles.archiveMeta} numberOfLines={2}>Explore seu inventário completo por estações</Text>
              </View>
              <MaterialCommunityIcons name="arrow-right" size={24} color={theme.colors.accentText} />
            </TouchableOpacity>
          </View>
        )}

      </ScrollView>
        <BottomNav activeTab="Closet" />
      </SafeAreaView>
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
  outerContainer: { flex: 1, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' },
  container: { flex: 1, width: '100%', maxWidth: 480, backgroundColor: theme.colors.paper, position: 'relative', overflow: 'hidden' },
  scrollContent: { paddingBottom: 100 },
  headerHero: { width: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  heroTextContainer: { padding: 30, paddingBottom: 8, flex: 1 },
  heroTitle: { color: theme.colors.purpleText, fontSize: 32, fontWeight: 'bold' },
  heroSubtitle: { color: theme.colors.secondary, fontSize: 16, marginTop: 4 },
  addBtnFloating: { backgroundColor: theme.colors.purple, width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', marginRight: 30, marginBottom: 8 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginVertical: 30 },
  divider: { flex: 1, height: 1, backgroundColor: theme.colors.line },
  sectionTitle: { color: theme.colors.secondary, fontSize: 12, marginHorizontal: 15 },

  listContainer: { paddingHorizontal: 20 },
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
  archiveThumb: {
    width: 96,
    height: 96,
    backgroundColor: theme.colors.lilacBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  archiveEmoji: { fontSize: 28 },
  archiveInfo: { flex: 1, padding: 12, justifyContent: 'center' },
  archiveName: { color: theme.colors.ink, fontWeight: 'bold', fontSize: 14 },
  archiveMeta: { color: theme.colors.secondary, fontSize: 12, marginTop: 2 },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginBottom: 12,
  },
  });
}
