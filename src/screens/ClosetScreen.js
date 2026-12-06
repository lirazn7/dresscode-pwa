import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, Image,
  TouchableOpacity, Modal, TextInput, Alert,
  Platform, StatusBar, SafeAreaView, KeyboardAvoidingView, ScrollView
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { encodeUriToBase64DataUrl } from '../utils/imageHelper';
import BottomNav from '../components/BottomNav';
import Skeleton from '../components/Skeleton';
import { useTheme } from '../themeContext';

// ── INFRAESTRUTURA DO GOOGLE CLOUD ─────────────────────────────────────────
import { db } from '../database/firebase';
import {
  collection, addDoc, getDocs, query, where
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';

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

export default function ClosetScreen({ navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { user } = useAuth();
  const secureUserId = user?.uid || user?.id;

  // NAVEGAÇÃO INTERNA: 'home' | 'catalog' | 'pieces_home' | 'piece_detail'
  const [viewMode, setViewMode] = useState('home');

  // ESTADOS DE DADOS NoSQL
  const [catalogs, setCatalogs] = useState([]);
  const [pieceCategories, setPieceCategories] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [itemsList, setItemsList] = useState([]);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  // ESTADOS DOS MODAIS
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [modalTarget, setModalTarget] = useState('collection'); // 'collection' ou 'piece_cat'
  const [newName, setNewName] = useState('');
  const [newEmoji, setNewEmoji] = useState('👕');

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [tempImage, setTempImage] = useState(null);
  const [pieceLegenda, setPieceLegenda] = useState('');

  /**
   * 📜 MÉTODO EDUCATIVO: LEITURA NO FIRESTORE
   * Buscamos as coleções de looks e categorias criadas para o usuário logado.
   */
  const fetchData = async () => {
    if (!secureUserId) return;
    setLoading(true);
    try {
      // 1. Buscar Coleções/Looks
      const catalogsRef = collection(db, 'catalogs');
      const qCatalogs = query(catalogsRef, where('userid', '==', secureUserId));
      const querySnapCatalogs = await getDocs(qCatalogs);

      const catalogsList = [];
      querySnapCatalogs.forEach((doc) => {
        catalogsList.push({ id: doc.id, ...doc.data() });
      });
      setCatalogs(catalogsList);

      // 2. Buscar Categorias de Peças
      const categoriesRef = collection(db, 'piece_categories');
      const qCategories = query(categoriesRef, where('userid', '==', secureUserId));
      const querySnapCategories = await getDocs(qCategories);

      const categoriesList = [];
      querySnapCategories.forEach((doc) => {
        categoriesList.push({ id: doc.id, ...doc.data() });
      });
      setPieceCategories(categoriesList);

    } catch (e) {
      // Erro silencioso: a tela mostra o estado vazio.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [secureUserId]);

  /**
   * ➕ ESCRITA NO BANCO NOSQL
   * Cria dinamicamente novos agrupadores no banco utilizando addDoc.
   */
  const handleCreateNew = async () => {
    if (!newName.trim() || !secureUserId) return;
    const targetCollection = modalTarget === 'collection' ? 'catalogs' : 'piece_categories';

    try {
      await addDoc(collection(db, targetCollection), {
        userid: secureUserId,
        nome: newName.trim(),
        emoji: newEmoji
      });

      setNewName('');
      setShowCreateModal(false);
      fetchData();
    } catch (e) {
      Alert.alert("Erro", "Não foi possível criar o item.");
    }
  };

  /**
   * 📂 ABRIR CONTEÚDO DOS LOOKS OU ESTAÇÕES
   */
  const openContent = async (item, type) => {
    setSelectedItem(item);
    setViewMode(type === 'collection' ? 'catalog' : 'piece_detail');
    setLoading(true);

    try {
      const filterColumn = type === 'collection' ? 'catalogid' : 'piece_category_id';
      const itemsRef = collection(db, 'catalog_items');
      const qItems = query(itemsRef, where(filterColumn, '==', item.id));

      const querySnapItems = await getDocs(qItems);
      const fetchedItems = [];
      querySnapItems.forEach((doc) => {
        fetchedItems.push({ id: doc.id, ...doc.data() });
      });

      setItemsList(fetchedItems);
    } catch (e) {
      // Erro silencioso: a tela mostra o estado vazio.
    } finally {
      setLoading(false);
    }
  };

  /**
   * 📸 CAPTURA E COMPACTAÇÃO DA ROUPA
   */
  const handlePickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.3, // Reduz o peso da imagem para manter a string leve
    });

    if (!result.canceled) {
      setTempImage(result.assets[0]);
      setPieceLegenda('');
      setShowUploadModal(true);
    }
  };

  /**
   * 💾 SALVAMENTO REAL EM BASE64 NO FIRESTORE
   */
  const confirmUpload = async () => {
    if (!tempImage || !secureUserId) return;
    setShowUploadModal(false);
    setUploading(true);

    try {
      const finalImageString = await encodeUriToBase64DataUrl(tempImage.uri, {
        maxDimension: 720,
        quality: 0.6,
      });

      const dbPayload = {
        imageuri: finalImageString,
        legenda: pieceLegenda.trim(),
        userid: secureUserId,
        createdAt: new Date().toISOString()
      };

      if (viewMode === 'catalog') {
        dbPayload.catalogid = selectedItem.id;
      } else {
        dbPayload.piece_category_id = selectedItem.id;
      }

      // Gravando o novo item de vestuário diretamente no Firestore NoSQL
      await addDoc(collection(db, 'catalog_items'), dbPayload);

      // Atualiza a listagem na tela
      openContent(selectedItem, viewMode === 'catalog' ? 'collection' : 'piece_cat');
    } catch (error) {
      Alert.alert("Erro", "Falha ao salvar peça no Google Cloud.");
    } finally {
      setUploading(false);
      setTempImage(null);
    }
  };

  const handleBack = () => {
    if (viewMode === 'catalog' || viewMode === 'pieces_home') setViewMode('home');
    else if (viewMode === 'piece_detail') setViewMode('pieces_home');
    else navigation.goBack();
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.responsiveContainer}>
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />

        <View style={styles.topBar}>
          {viewMode === 'home' ? (
            <View style={{ width: 28 }} />
          ) : (
            <TouchableOpacity onPress={handleBack} style={{ padding: 2 }}>
              <MaterialCommunityIcons name="arrow-left" size={26} color={theme.colors.purpleText} />
            </TouchableOpacity>
          )}
          <Text style={styles.topLogo}>Meu Closet</Text>
          <TouchableOpacity onPress={() => {
            if (viewMode === 'home') { setModalTarget('collection'); setShowCreateModal(true); }
            else if (viewMode === 'pieces_home') { setModalTarget('piece_cat'); setShowCreateModal(true); }
            else if (viewMode === 'catalog' || viewMode === 'piece_detail') handlePickImage();
          }}>
            <MaterialCommunityIcons
              name={(viewMode === 'catalog' || viewMode === 'piece_detail') ? "camera-plus" : "plus-box-outline"}
              size={26} color={theme.colors.purpleText}
            />
          </TouchableOpacity>
        </View>

        {loading && <ArchiveSkeletonRows styles={styles} />}

        {!loading && viewMode === 'home' && (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={styles.heroSection}>
              <Text style={styles.heroTitle}>Meu Closet</Text>
              <Text style={styles.heroSub}>Curadoria Pessoal</Text>
            </View>
            <View style={styles.sectionDivider}>
              <View style={styles.dividerLine} /><Text style={styles.dividerText}>Coleções</Text><View style={styles.dividerLine} />
            </View>
            <View style={styles.listContainer}>
              {catalogs.map((cat) => (
                <TouchableOpacity key={cat.id} style={styles.archiveRow} onPress={() => openContent(cat, 'collection')}>
                  <View style={styles.archiveThumb}>
                    <Text style={styles.archiveEmoji}>{cat.emoji || '👕'}</Text>
                  </View>
                  <View style={styles.archiveInfo}>
                    <Text style={styles.archiveName} numberOfLines={1}>{cat.nome}</Text>
                    <Text style={styles.archiveMeta}>Coleção de looks</Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.accentText} />
                </TouchableOpacity>
              ))}
              {catalogs.length === 0 && (
                <TouchableOpacity
                  style={styles.emptyClosetCard}
                  onPress={() => { setModalTarget('collection'); setShowCreateModal(true); }}
                >
                  <MaterialCommunityIcons name="plus-circle-outline" size={28} color={theme.colors.accentText} />
                  <Text style={styles.emptyClosetText}>Toque para criar sua primeira coleção de looks</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.archiveRow} onPress={() => setViewMode('pieces_home')}>
                <View style={styles.archiveThumb}>
                  <MaterialCommunityIcons name="hanger" size={28} color={theme.colors.accentText} />
                </View>
                <View style={styles.archiveInfo}>
                  <Text style={styles.archiveName} numberOfLines={1}>Peças Individuais</Text>
                  <Text style={styles.archiveMeta}>Inventário completo</Text>
                </View>
                <MaterialCommunityIcons name="arrow-right" size={20} color={theme.colors.accentText} />
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}

        {!loading && viewMode === 'pieces_home' && (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={styles.heroSection}>
              <Text style={styles.heroTitle}>Minhas Peças</Text>
              <Text style={styles.heroSub}>Catálogo Geral</Text>
            </View>
            <View style={styles.sectionDivider}>
              <View style={styles.dividerLine} /><Text style={styles.dividerText}>Categorias</Text><View style={styles.dividerLine} />
            </View>
            <View style={styles.listContainer}>
              {pieceCategories.map((cat) => (
                <TouchableOpacity key={cat.id} style={styles.archiveRow} onPress={() => openContent(cat, 'piece_cat')}>
                  <View style={styles.archiveThumb}>
                    <Text style={styles.archiveEmoji}>{cat.emoji || '👕'}</Text>
                  </View>
                  <View style={styles.archiveInfo}>
                    <Text style={styles.archiveName} numberOfLines={1}>{cat.nome}</Text>
                    <Text style={styles.archiveMeta}>Categoria de peças</Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.accentText} />
                </TouchableOpacity>
              ))}
              {pieceCategories.length === 0 && (
                <TouchableOpacity
                  style={styles.emptyClosetCard}
                  onPress={() => { setModalTarget('piece_cat'); setShowCreateModal(true); }}
                >
                  <MaterialCommunityIcons name="plus-circle-outline" size={28} color={theme.colors.accentText} />
                  <Text style={styles.emptyClosetText}>Crie categorias (Ex: Camisetas, Tênis, Casacos)</Text>
                </TouchableOpacity>
              )}
            </View>
          </ScrollView>
        )}

        {!loading && (viewMode === 'catalog' || viewMode === 'piece_detail') && (
          <FlatList
            data={itemsList}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={
              <View style={styles.detailHeader}>
                <Text style={styles.detailTitle}>{selectedItem?.emoji} {selectedItem?.nome}</Text>
                <Text style={styles.detailSub}>{itemsList.length} itens guardados</Text>
              </View>
            }
            ListEmptyComponent={
              <TouchableOpacity style={[styles.emptyClosetCard, { marginHorizontal: 20 }]} onPress={handlePickImage}>
                <MaterialCommunityIcons name="camera-plus-outline" size={32} color={theme.colors.accentText} />
                <Text style={styles.emptyClosetText}>Nenhuma peça ainda. Toque para adicionar uma foto!</Text>
              </TouchableOpacity>
            }
            renderItem={({ item }) => (
              <View style={styles.archiveRow}>
                <Image source={{ uri: item.imageuri }} style={styles.archivePhoto} />
                <View style={styles.archiveInfo}>
                  <Text style={styles.archiveName} numberOfLines={1}>{item.legenda || 'Peça do closet'}</Text>
                  <Text style={styles.archiveMeta}>Peça</Text>
                </View>
              </View>
            )}
          />
        )}

        {/* BARRA DE NAVEGAÇÃO PADRONIZADA (TAMANHO VITRINE) */}
        <BottomNav
          activeTab="Closet"
          onReselect={() => setViewMode('home')}
        />

        {/* MODAL CRIAR */}
        <Modal visible={showCreateModal} animationType="fade" transparent>
          <View style={styles.modalOverlay}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalContent}>
              <Text style={styles.modalTitle}>{modalTarget === 'collection' ? 'Nova Coleção' : 'Nova Categoria'}</Text>
              <Text style={styles.fieldLabel}>Emoji</Text>
              <TextInput style={styles.emojiInput} value={newEmoji} onChangeText={setNewEmoji} maxLength={2} />
              <Text style={styles.fieldLabel}>Nome</Text>
              <TextInput style={styles.textInput} placeholder="Nome" placeholderTextColor={theme.colors.secondary} value={newName} onChangeText={setNewName} returnKeyType="done" onSubmitEditing={handleCreateNew} />
              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setShowCreateModal(false)}><Text style={{ color: theme.colors.secondary }}>Cancelar</Text></TouchableOpacity>
                <TouchableOpacity style={styles.saveBtn} onPress={handleCreateNew}><Text style={styles.saveBtnText}>Criar</Text></TouchableOpacity>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>

        {/* MODAL UPLOAD */}
        <Modal visible={showUploadModal} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalContent}>
              <Text style={styles.modalTitle}>Detalhes da Peça</Text>
              {tempImage && <Image source={{ uri: tempImage.uri }} style={styles.previewImg} />}
              <TextInput style={styles.textInput} placeholder="Nome da peça (Ex: Tênis Branco)" placeholderTextColor={theme.colors.secondary} value={pieceLegenda} onChangeText={setPieceLegenda} returnKeyType="done" onSubmitEditing={confirmUpload} />
              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setShowUploadModal(false)}><Text style={{ color: theme.colors.secondary }}>Cancelar</Text></TouchableOpacity>
                <TouchableOpacity style={styles.saveBtn} onPress={confirmUpload}><Text style={styles.saveBtnText}>Salvar</Text></TouchableOpacity>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>
      </SafeAreaView>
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
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: Platform.OS === 'web' ? 16 : (Platform.OS === 'ios' ? 50 : 35), paddingBottom: 20, width: '100%' },
  topLogo: { color: theme.colors.purpleText, fontSize: 18, fontWeight: 'bold' },
  emptyClosetCard: {
    width: '100%',
    backgroundColor: theme.colors.card,
    borderRadius: 16,
    padding: 24,
    marginBottom: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.line,
    gap: 8,
  },
  emptyClosetText: {
    color: theme.colors.secondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  scrollContent: { paddingBottom: 150 },
  heroSection: { padding: 30, paddingTop: 10 },
  heroTitle: { color: theme.colors.purpleText, fontSize: 32, fontWeight: 'bold' },
  heroSub: { color: theme.colors.secondary, fontSize: 16 },
  sectionDivider: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: theme.colors.line },
  dividerText: { color: theme.colors.secondary, fontSize: 12, marginHorizontal: 15 },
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
  archivePhoto: { width: 96, height: 96, resizeMode: 'cover' },
  archiveInfo: { flex: 1, padding: 12, justifyContent: 'center' },
  archiveName: { color: theme.colors.ink, fontSize: 16, fontWeight: 'bold' },
  archiveMeta: { color: theme.colors.secondary, fontSize: 12, marginTop: 4 },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginBottom: 12,
  },
  listContent: { paddingBottom: 120, paddingTop: 12, paddingHorizontal: 20 },
  detailHeader: { padding: 24, paddingHorizontal: 4 },
  detailTitle: { color: theme.colors.purpleText, fontSize: 28, fontWeight: 'bold' },
  detailSub: { color: theme.colors.secondary, fontSize: 12 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 25 },
  modalContent: { width: '100%', maxWidth: 420, backgroundColor: theme.colors.card, borderRadius: 16, padding: 25, borderWidth: 1, borderColor: theme.colors.line },
  modalTitle: { color: theme.colors.ink, fontSize: 20, fontWeight: 'bold', marginBottom: 20 },
  previewImg: { width: '100%', height: 200, borderRadius: 12, marginBottom: 20 },
  fieldLabel: { color: theme.colors.secondary, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  emojiInput: { backgroundColor: theme.colors.card, color: theme.colors.ink, fontSize: 28, textAlign: 'center', borderRadius: 12, height: 60, marginBottom: 15, borderWidth: 1, borderColor: theme.colors.line, outlineStyle: 'none' },
  textInput: { backgroundColor: theme.colors.card, color: theme.colors.ink, fontSize: 16, borderRadius: 12, height: 52, paddingHorizontal: 15, marginBottom: 20, borderWidth: 1, borderColor: theme.colors.line, outlineStyle: 'none' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 25 },
  saveBtn: { backgroundColor: theme.colors.purple, paddingHorizontal: 25, paddingVertical: 12, borderRadius: 12 },
  saveBtnText: { color: theme.colors.white, fontWeight: 'bold' }
  });
}
