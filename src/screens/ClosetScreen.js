import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, FlatList, Image, useWindowDimensions, 
  TouchableOpacity, ActivityIndicator, Modal, TextInput, Alert, 
  Platform, StatusBar, SafeAreaView, KeyboardAvoidingView, ScrollView
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { encodeUriToBase64DataUrl } from '../utils/imageHelper';
import BottomNav from '../components/BottomNav';
import theme from '../theme';

// ── INFRAESTRUTURA DO GOOGLE CLOUD ─────────────────────────────────────────
import { db } from '../database/firebase';
import { 
  collection, addDoc, getDocs, query, where 
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';

export default function ClosetScreen({ navigation }) {
  const { user } = useAuth();
  const secureUserId = user?.uid || user?.id;
  const { width: windowWidth } = useWindowDimensions();
  const appWidth = Math.min(windowWidth, 480);
  const columnWidth = (appWidth - 55) / 2;
  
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
      console.log("Erro ao buscar dados do closet:", e); 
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
      console.log("Erro ao carregar itens:", e);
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
      console.log(error);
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
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
        
        <View style={styles.topBar}>
          {viewMode === 'home' ? (
            <View style={{ width: 28 }} />
          ) : (
            <TouchableOpacity onPress={handleBack} style={{ padding: 2 }}>
              <MaterialCommunityIcons name="arrow-left" size={26} color={theme.colors.purple} />
            </TouchableOpacity>
          )}
          <Text style={styles.topLogo}>MEU CLOSET</Text>
          <TouchableOpacity onPress={() => {
            if (viewMode === 'home') { setModalTarget('collection'); setShowCreateModal(true); }
            else if (viewMode === 'pieces_home') { setModalTarget('piece_cat'); setShowCreateModal(true); }
            else if (viewMode === 'catalog' || viewMode === 'piece_detail') handlePickImage();
          }}>
            <MaterialCommunityIcons 
              name={(viewMode === 'catalog' || viewMode === 'piece_detail') ? "camera-plus" : "plus-box-outline"} 
              size={26} color={theme.colors.purple} 
            />
          </TouchableOpacity>
        </View>

        {loading && <ActivityIndicator size="large" color={theme.colors.accent} style={{ flex: 1 }} />}

        {!loading && viewMode === 'home' && (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={styles.heroSection}>
              <Text style={styles.heroTitle}>Meu Closet</Text>
              <Text style={styles.heroSub}>Curadoria Pessoal</Text>
            </View>
            <View style={styles.sectionDivider}>
              <View style={styles.dividerLine} /><Text style={styles.dividerText}>COLEÇÕES</Text><View style={styles.dividerLine} />
            </View>
            <View style={styles.gridContainer}>
              {catalogs.map((cat, index) => (
                <TouchableOpacity key={cat.id} style={[styles.categoryCard, { width: columnWidth }, index % 3 === 2 && styles.wideCard]} onPress={() => openContent(cat, 'collection')}>
                  <Image source={{ uri: 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?q=80&w=1000' }} style={styles.catImg} />
                  <View style={index % 3 === 2 ? styles.glassInfoWide : styles.glassInfo}>
                    <Text style={styles.catName}>{cat.emoji} {cat.nome}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.accent} />
                  </View>
                </TouchableOpacity>
              ))}
              {catalogs.length === 0 && (
                <TouchableOpacity
                  style={styles.emptyClosetCard}
                  onPress={() => { setModalTarget('collection'); setShowCreateModal(true); }}
                >
                  <MaterialCommunityIcons name="plus-circle-outline" size={28} color={theme.colors.accent} />
                  <Text style={styles.emptyClosetText}>Toque para criar sua primeira coleção de looks</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.wideCard} onPress={() => setViewMode('pieces_home')}>
                <Image source={{ uri: 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?q=80&w=1000' }} style={styles.catImg} />
                <View style={styles.glassInfoWide}>
                  <Text style={styles.catName}>Peças Individuais</Text>
                  <MaterialCommunityIcons name="arrow-right" size={20} color={theme.colors.accent} />
                </View>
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
              <View style={styles.dividerLine} /><Text style={styles.dividerText}>CATEGORIAS</Text><View style={styles.dividerLine} />
            </View>
            <View style={styles.gridContainer}>
              {pieceCategories.map((cat, index) => (
                <TouchableOpacity key={cat.id} style={[styles.categoryCard, { width: columnWidth }, index % 3 === 2 && styles.wideCard]} onPress={() => openContent(cat, 'piece_cat')}>
                  <Image source={{ uri: 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?q=80&w=1000' }} style={styles.catImg} />
                  <View style={index % 3 === 2 ? styles.glassInfoWide : styles.glassInfo}>
                    <Text style={styles.catName}>{cat.emoji} {cat.nome}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.accent} />
                  </View>
                </TouchableOpacity>
              ))}
              {pieceCategories.length === 0 && (
                <TouchableOpacity
                  style={styles.emptyClosetCard}
                  onPress={() => { setModalTarget('piece_cat'); setShowCreateModal(true); }}
                >
                  <MaterialCommunityIcons name="plus-circle-outline" size={28} color={theme.colors.accent} />
                  <Text style={styles.emptyClosetText}>Crie categorias (Ex: Camisetas, Tênis, Casacos)</Text>
                </TouchableOpacity>
              )}
            </View>
          </ScrollView>
        )}

        {!loading && (viewMode === 'catalog' || viewMode === 'piece_detail') && (
          <FlatList
            data={itemsList}
            numColumns={2}
            keyExtractor={(item) => item.id}
            columnWrapperStyle={styles.columnStyle}
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={
              <View style={styles.detailHeader}>
                <Text style={styles.detailTitle}>{selectedItem?.emoji} {selectedItem?.nome.toUpperCase()}</Text>
                <Text style={styles.detailSub}>{itemsList.length} ITENS SALVOS</Text>
              </View>
            }
            ListEmptyComponent={
              <TouchableOpacity style={[styles.emptyClosetCard, { marginHorizontal: 20 }]} onPress={handlePickImage}>
                <MaterialCommunityIcons name="camera-plus-outline" size={32} color={theme.colors.accent} />
                <Text style={styles.emptyClosetText}>Nenhuma peça ainda. Toque para adicionar uma foto!</Text>
              </TouchableOpacity>
            }
            renderItem={({ item, index }) => (
              <View style={[styles.itemCard, { width: columnWidth, marginTop: index % 2 !== 0 ? 24 : 0 }]}>
                <Image source={{ uri: item.imageuri }} style={styles.itemImg} />
                {item.legenda ? (
                  <View style={styles.itemFooter}>
                    <Text style={styles.itemLegenda}>{item.legenda}</Text>
                  </View>
                ) : null}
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
              <TextInput style={styles.emojiInput} value={newEmoji} onChangeText={setNewEmoji} maxLength={2} />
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
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: Platform.OS === 'web' ? 18 : 50, paddingBottom: 20, width: '100%' },
  topLogo: { color: theme.colors.purple, fontSize: 18, fontWeight: 'bold', letterSpacing: 2 },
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
    cursor: 'pointer',
  },
  emptyClosetText: {
    color: theme.colors.secondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  scrollContent: { paddingBottom: 150 },
  heroSection: { padding: 30, paddingTop: 10 },
  heroTitle: { color: theme.colors.purple, fontSize: 32, fontWeight: 'bold' },
  heroSub: { color: theme.colors.secondary, fontSize: 16 },
  sectionDivider: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: theme.colors.line },
  dividerText: { color: theme.colors.secondary, fontSize: 10, letterSpacing: 3, marginHorizontal: 15 },
  gridContainer: { paddingHorizontal: 20, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  categoryCard: { height: 220, borderRadius: 16, overflow: 'hidden', marginBottom: 15, backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.line },
  wideCard: { width: '100%', height: 120, borderRadius: 16, overflow: 'hidden', marginBottom: 15, backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.line, justifyContent: 'flex-end' },
  catImg: { ...StyleSheet.absoluteFillObject, opacity: 0.85 },
  glassInfo: { position: 'absolute', bottom: 10, left: 10, right: 10, backgroundColor: theme.colors.card, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: theme.colors.line },
  glassInfoWide: { width: '100%', backgroundColor: theme.colors.card, padding: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: theme.colors.line },
  catName: { color: theme.colors.ink, fontWeight: 'bold', fontSize: 16 },
  listContent: { paddingBottom: 120, paddingTop: 12 },
  columnStyle: { paddingHorizontal: 20, justifyContent: 'space-between' },
  detailHeader: { padding: 24 },
  detailTitle: { color: theme.colors.purple, fontSize: 28, fontWeight: 'bold' },
  detailSub: { color: theme.colors.secondary, fontSize: 12, letterSpacing: 2 },
  itemCard: { borderRadius: 16, overflow: 'hidden', backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.line },
  itemImg: { width: '100%', height: 220, resizeMode: 'cover' },
  itemFooter: { padding: 10, backgroundColor: theme.colors.card },
  itemLegenda: { color: theme.colors.ink, fontSize: 12, fontWeight: 'bold' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 25 },
  modalContent: { width: '100%', maxWidth: 420, backgroundColor: theme.colors.card, borderRadius: 16, padding: 25, borderWidth: 1, borderColor: theme.colors.line },
  modalTitle: { color: theme.colors.ink, fontSize: 20, fontWeight: 'bold', marginBottom: 20 },
  previewImg: { width: '100%', height: 200, borderRadius: 12, marginBottom: 20 },
  emojiInput: { backgroundColor: theme.colors.card, color: theme.colors.ink, fontSize: 32, textAlign: 'center', borderRadius: 12, height: 60, marginBottom: 15, borderWidth: 1, borderColor: theme.colors.line, outlineStyle: 'none' },
  textInput: { backgroundColor: theme.colors.card, color: theme.colors.ink, fontSize: 16, borderRadius: 12, height: 52, paddingHorizontal: 15, marginBottom: 20, borderWidth: 1, borderColor: theme.colors.line, outlineStyle: 'none' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 25 },
  saveBtn: { backgroundColor: theme.colors.purple, paddingHorizontal: 25, paddingVertical: 12, borderRadius: 12 },
  saveBtnText: { color: '#fff', fontWeight: 'bold' }
});
