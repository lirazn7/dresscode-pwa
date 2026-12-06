import React, { useState, useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Image, ScrollView, Alert, ActivityIndicator, StatusBar, SafeAreaView, Platform } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { encodeUriToBase64DataUrl } from '../utils/imageHelper';
import { useTheme } from '../themeContext';

// ── IMPORTAÇÃO DA INFRA DO GOOGLE CLOUD ───────────────────────────
import { db } from '../database/firebase';
import { useAuth } from '../contexts/AuthContext';
import { collection, addDoc } from 'firebase/firestore';

export default function CreatePostScreen({ navigation }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { user } = useAuth();

  const [image, setImage] = useState(null);
  const [legenda, setLegenda] = useState('');
  const [marcas, setMarcas] = useState('');
  const [loading, setLoading] = useState(false);

  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.6, // Reduz um pouco a qualidade para otimizar o tamanho do texto no banco
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const handlePublish = async () => {
    if (!image) return Alert.alert('Atenção', 'Selecione uma foto para o seu post!');

    // Resgata o ID único seguro do Firebase Auth
    const secureUserId = user?.uid || user?.id;
    if (!secureUserId) {
      return Alert.alert('Erro Interno', 'Não conseguimos identificar o seu usuário logado.');
    }

    setLoading(true);

    try {
      // ── 1. TRANSFORMAÇÃO E COMPACTAÇÃO DA IMAGEM EM BASE64 (WEB + MOBILE) ──
      const finalImageString = await encodeUriToBase64DataUrl(image, {
        maxDimension: 960,
        quality: 0.65,
      });
      // ── 2. SALVAR O DOCUMENTO REAL NO CLOUD FIRESTORE ──────────────────────
      await addDoc(collection(db, 'posts'), {
        userid: secureUserId,
        username: user?.username || 'user_dresscode',
        nome: user?.nome || user?.username || 'Usuário DressCode',
        imageuri: finalImageString, // O texto da imagem vai direto para o banco NoSQL!
        legenda: legenda.trim(),
        marcas: marcas.trim(),
        likes_count: 0,
        comments_count: 0,
        createdAt: new Date().toISOString()
      });

      setLoading(false);
      Alert.alert('Sucesso!', 'Seu look foi publicado de verdade pelo app!', [
        { text: 'OK', onPress: () => navigation.goBack() }
      ]);

    } catch (error) {
      setLoading(false);
      console.error('Erro no processo de upload:', error);
      Alert.alert('Erro', 'Ocorreu um problema ao salvar o post na nuvem.');
    }
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.responsiveContainer}>
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />

        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Voltar">
            <MaterialCommunityIcons name="chevron-left" size={28} color={theme.colors.accentText} />
            <Text style={styles.backText}>Voltar</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Novo Look</Text>
          <TouchableOpacity onPress={handlePublish} disabled={loading || !image} style={styles.publishBtnWrapper}>
            {loading ? (
              <View style={[styles.publishBtn, styles.publishBtnDisabled]}>
                <ActivityIndicator color={theme.colors.white} size="small" />
              </View>
            ) : (
              <View style={[styles.publishBtn, !image && styles.publishBtnDisabled]}>
                <Text style={[styles.publishText, !image && styles.publishTextDisabled]}>Publicar</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <TouchableOpacity style={styles.imagePicker} onPress={pickImage} disabled={loading}>
            {image ? (
              <Image source={{ uri: image }} style={styles.previewImg} />
            ) : (
              <View style={styles.imagePickerEmpty}>
                <MaterialCommunityIcons name="camera-plus-outline" size={38} color={theme.colors.accentText} />
                <Text style={styles.imagePickerText}>Adicionar Foto</Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.sectionDivider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>Detalhes do look</Text>
            <View style={styles.dividerLine} />
          </View>

          <Text style={styles.fieldLabel}>Legenda</Text>
          <TextInput
            style={[styles.input, styles.inputMultiline]}
            placeholder="Escreva uma legenda para o seu look..."
            placeholderTextColor={theme.colors.secondary}
            multiline
            value={legenda}
            onChangeText={setLegenda}
            editable={!loading}
          />

          <Text style={styles.fieldLabel}>Marcas ou links</Text>
          <TextInput
            style={styles.input}
            placeholder="Marcas ou links das peças..."
            placeholderTextColor={theme.colors.secondary}
            value={marcas}
            onChangeText={setMarcas}
            editable={!loading}
          />
        </ScrollView>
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
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: Platform.OS === 'web' ? 16 : (Platform.OS === 'ios' ? 50 : 35), paddingBottom: 15 },
  backBtn: { flexDirection: 'row', alignItems: 'center', minHeight: 44, minWidth: 44 },
  backText: { color: theme.colors.accentText, fontSize: 16, marginLeft: 4 },
  headerTitle: { color: theme.colors.ink, fontSize: 18, fontWeight: 'bold', flex: 1, textAlign: 'center' },
  publishBtnWrapper: { borderRadius: theme.radius.md, overflow: 'hidden' },
  publishBtn: { paddingHorizontal: 20, paddingVertical: 9, borderRadius: theme.radius.md, alignItems: 'center', justifyContent: 'center', minWidth: 90, minHeight: 44, backgroundColor: theme.colors.purple },
  publishBtnDisabled: { backgroundColor: theme.colors.line },
  publishText: { color: theme.colors.white, fontWeight: 'bold', fontSize: 14 },
  publishTextDisabled: { color: theme.colors.secondary },
  scrollContent: { padding: 20, paddingBottom: 60 },
  imagePicker: { width: '100%', height: 380, backgroundColor: theme.colors.card, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginBottom: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.line, overflow: 'hidden' },
  imagePickerEmpty: { alignItems: 'center' },
  imagePickerText: { color: theme.colors.secondary, fontSize: 14, marginTop: 10, fontWeight: '600' },
  previewImg: { width: '100%', height: '100%' },
  sectionDivider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: theme.colors.line },
  dividerText: { color: theme.colors.secondary, fontSize: 12, fontWeight: '700', marginHorizontal: 15 },
  fieldLabel: { color: theme.colors.secondary, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: { backgroundColor: theme.colors.card, borderRadius: theme.radius.md, padding: 15, color: theme.colors.ink, marginBottom: 15, fontSize: 16, borderWidth: 1, borderColor: theme.colors.line, outlineStyle: 'none' },
  inputMultiline: { minHeight: 80, textAlignVertical: 'top' }
  });
}
