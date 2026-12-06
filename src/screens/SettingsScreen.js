import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Switch,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  StatusBar,
  Platform,
  KeyboardAvoidingView,
  Image,
  Pressable,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  verifyBeforeUpdateEmail,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../database/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../themeContext';
import {
  sanitizeUsernameInput,
  saveUserProfileChanges,
} from '../services/userService';

export default function SettingsScreen({ navigation }) {
  const theme = useTheme();
  const { mode, setMode } = theme;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { user, signOut, updateUserSession, refreshUser } = useAuth();
  const userId = user?.uid || user?.id;

  const providers = auth.currentUser?.providerData?.map((p) => p.providerId) || [];
  const hasGoogleProvider = providers.includes('google.com');
  const hasPasswordProvider = providers.includes('password') || !hasGoogleProvider;

  // Preferências rápidas de perfil/privacidade
  const [showStyleBadge, setShowStyleBadge] = useState(user?.showStyleBadge !== false);
  const [allowShare, setAllowShare] = useState(user?.allowShare !== false);

  // Modal: Alterar @username de perfil e login
  const [usernameModal, setUsernameModal] = useState(false);
  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [savingUsername, setSavingUsername] = useState(false);

  // Modal: Alterar E-mail de login
  const [emailModal, setEmailModal] = useState(false);
  const [newEmail, setNewEmail] = useState(user?.email || '');
  const [emailCurrentPass, setEmailCurrentPass] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  // Modal: Alterar Senha de acesso
  const [passwordModal, setPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [sendingReset, setSendingReset] = useState(false);

  const handleTogglePreference = async (field, value) => {
    if (field === 'showStyleBadge') setShowStyleBadge(value);
    if (field === 'allowShare') setAllowShare(value);

    try {
      await saveUserProfileChanges(userId, { [field]: value }, user);
      await updateUserSession({ [field]: value });
    } catch (e) {
      Alert.alert('Erro', 'Não foi possível salvar sua preferência.');
    }
  };

  const handleCopyUsername = async () => {
    const handle = `@${user?.username || ''}`;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(handle);
      Alert.alert('Copiado!', `${handle} copiado. Você pode usar seu @username para fazer login!`);
    } else {
      Alert.alert('Login com @username', `Seu identificador de login rápido é ${handle}.`);
    }
  };

  const handleSaveUsername = async () => {
    if (!userId) return;
    setSavingUsername(true);
    try {
      const updated = await saveUserProfileChanges(
        userId,
        { username: newUsername },
        user
      );
      await updateUserSession(updated);
      await refreshUser?.();
      setUsernameModal(false);
      Alert.alert('Sucesso!', `Seu identificador e login agora é @${updated.username}.`);
    } catch (err) {
      Alert.alert('Não foi possível alterar', err.message || 'Tente outro @username.');
    } finally {
      setSavingUsername(false);
    }
  };

  const handleSaveEmail = async () => {
    const cleaned = newEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@') || !cleaned.includes('.')) {
      return Alert.alert('Atenção', 'Informe um endereço de e-mail válido.');
    }
    if (cleaned === (user?.email || '').toLowerCase()) {
      return Alert.alert('Atenção', 'Este já é o seu e-mail atual.');
    }
    if (!emailCurrentPass.trim()) {
      return Alert.alert('Segurança', 'Confirme sua senha atual para alterar o e-mail de login.');
    }

    setSavingEmail(true);
    try {
      const fbUser = auth.currentUser;
      if (!fbUser || !fbUser.email) {
        throw new Error('Sessão expirada. Saia e faça login novamente.');
      }

      const cred = EmailAuthProvider.credential(fbUser.email, emailCurrentPass);
      await reauthenticateWithCredential(fbUser, cred);
      await verifyBeforeUpdateEmail(fbUser, cleaned);

      await updateDoc(doc(db, 'users', userId), { pendingEmail: cleaned });
      setEmailModal(false);
      setEmailCurrentPass('');
      Alert.alert(
        'Confirme no novo e-mail',
        `Enviamos um link de confirmação para ${cleaned}. Assim que confirmar, ele passará a valer no login.`
      );
    } catch (error) {
      let msg = 'Não foi possível solicitar a troca de e-mail.';
      if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        msg = 'Senha atual incorreta.';
      } else if (error.code === 'auth/email-already-in-use') {
        msg = 'Este e-mail já está vinculado a outra conta.';
      }
      Alert.alert('Erro', msg);
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSavePassword = async () => {
    if (!currentPassword.trim()) {
      return Alert.alert('Segurança', 'Digite sua senha atual.');
    }
    if (newPassword.length < 6) {
      return Alert.alert('Senha curta', 'A nova senha deve ter pelo menos 6 caracteres.');
    }
    if (newPassword !== confirmPassword) {
      return Alert.alert('Atenção', 'A confirmação da nova senha não coincide.');
    }

    setSavingPassword(true);
    try {
      const fbUser = auth.currentUser;
      if (!fbUser || !fbUser.email) {
        throw new Error('Sessão não autenticada. Faça login novamente.');
      }

      const credential = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, credential);
      await updatePassword(fbUser, newPassword);

      setPasswordModal(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Senha atualizada!', 'Sua senha de login foi alterada com segurança.');
    } catch (error) {
      let msg = 'Não foi possível alterar a senha.';
      if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        msg = 'Sua senha atual está incorreta.';
      } else if (error.code === 'auth/weak-password') {
        msg = 'Escolha uma senha mais forte (mínimo de 6 caracteres).';
      }
      Alert.alert('Erro', msg);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSendPasswordResetEmail = async () => {
    const targetEmail = user?.email || auth.currentUser?.email;
    if (!targetEmail) {
      return Alert.alert('Erro', 'Nenhum e-mail encontrado nesta conta.');
    }

    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      Alert.alert(
        'Link enviado!',
        `Enviamos um e-mail de redefinição de senha para ${targetEmail}.`
      );
    } catch (e) {
      Alert.alert('Erro', 'Não foi possível enviar o e-mail de redefinição agora.');
    } finally {
      setSendingReset(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert('Sair da conta', 'Deseja encerrar sua sessão no DressCode?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: signOut },
    ]);
  };

  return (
    <View style={styles.outerContainer}>
      <SafeAreaView style={styles.responsiveContainer}>
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />

        {/* HEADER */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() =>
              navigation.canGoBack()
                ? navigation.goBack()
                : navigation.navigate('Profile', { profileUser: user, currentUser: user })
            }
            accessibilityLabel="Voltar"
          >
            <MaterialCommunityIcons name="chevron-left" size={28} color={theme.colors.accentText} />
            <Text style={styles.backText}>Voltar</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Configurações e Conta</Text>
          <View style={{ width: 44 }} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* CARTÃO RESUMO DA CONTA */}
          <View style={styles.accountSummaryCard}>
            <View style={styles.accountAvatarWrap}>
              {user?.avatar_url ? (
                <Image source={{ uri: user.avatar_url }} style={styles.accountAvatar} />
              ) : (
                <MaterialCommunityIcons name="account" size={30} color={theme.colors.accentText} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.accountName} numberOfLines={1}>{user?.nome || 'Usuário DressCode'}</Text>
              <Text style={styles.accountHandle}>@{user?.username || 'user'}</Text>
              <View style={styles.providerBadgesRow}>
                <View style={styles.providerBadge}>
                  <MaterialCommunityIcons name="at" size={12} color={theme.colors.accentText} />
                  <Text style={styles.providerBadgeText}>Login com @ ativo</Text>
                </View>
                {hasGoogleProvider && (
                  <View style={styles.providerBadge}>
                    <MaterialCommunityIcons name="google" size={12} color={theme.colors.accentText} />
                    <Text style={styles.providerBadgeText}>Google</Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          {/* SEÇÃO 1: PERFIL PÚBLICO */}
          <Text style={styles.sectionTitle}>Perfil e identidade</Text>
          <View style={styles.sectionCard}>
            <TouchableOpacity
              style={styles.settingRow}
              onPress={() =>
                navigation.navigate('Profile', {
                  profileUser: user,
                  currentUser: user,
                  openEditProfile: Date.now(),
                })
              }
            >
              <View style={styles.settingIconBox}>
                <MaterialCommunityIcons name="account-edit-outline" size={20} color={theme.colors.accentText} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingLabel}>Editar Perfil Público</Text>
                <Text style={styles.settingSub}>Foto, nome, bio, estilo principal, local e link</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.secondary} />
            </TouchableOpacity>

            <View style={styles.rowDivider} />

            <TouchableOpacity
              style={styles.settingRow}
              onPress={() => {
                setNewUsername(user?.username || '');
                setUsernameModal(true);
              }}
            >
              <View style={styles.settingIconBox}>
                <MaterialCommunityIcons name="at" size={20} color={theme.colors.accentText} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingLabel}>Alterar @username</Text>
                <Text style={styles.settingSub}>Atual: @{user?.username} (usado no perfil e no login)</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.secondary} />
            </TouchableOpacity>

            <View style={styles.rowDivider} />

            <View style={styles.settingRow}>
              <View style={styles.settingIconBox}>
                <MaterialCommunityIcons name="tag-heart-outline" size={20} color={theme.colors.accentText} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingLabel}>Exibir tag de estilo no perfil</Text>
                <Text style={styles.settingSub}>Mostra sua estética favorita abaixo do @</Text>
              </View>
              <Text style={styles.switchStateText}>{showStyleBadge ? 'Ativado' : 'Desativado'}</Text>
              <Switch
                value={showStyleBadge}
                onValueChange={(v) => handleTogglePreference('showStyleBadge', v)}
                accessibilityLabel="Exibir tag de estilo no perfil"
                accessibilityRole="switch"
                accessibilityState={{ checked: showStyleBadge }}
                trackColor={{ false: theme.colors.line, true: theme.colors.accent }}
                thumbColor={showStyleBadge ? theme.colors.white : theme.colors.secondary}
              />
            </View>

            <View style={styles.rowDivider} />

            <View style={styles.settingRow}>
              <View style={styles.settingIconBox}>
                <MaterialCommunityIcons name="share-variant-outline" size={20} color={theme.colors.accentText} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingLabel}>Compartilhamento externo</Text>
                <Text style={styles.settingSub}>Permitir compartilhar link do seu perfil</Text>
              </View>
              <Text style={styles.switchStateText}>{allowShare ? 'Ativado' : 'Desativado'}</Text>
              <Switch
                value={allowShare}
                onValueChange={(v) => handleTogglePreference('allowShare', v)}
                accessibilityLabel="Compartilhamento externo"
                accessibilityRole="switch"
                accessibilityState={{ checked: allowShare }}
                trackColor={{ false: theme.colors.line, true: theme.colors.accent }}
                thumbColor={allowShare ? theme.colors.white : theme.colors.secondary}
              />
            </View>
          </View>

          {/* SEÇÃO: APARÊNCIA */}
          <Text style={styles.sectionTitle}>Aparência</Text>
          <View style={styles.sectionCard}>
            <View style={styles.settingRow}>
              <View style={styles.settingIconBox}>
                <MaterialCommunityIcons name="theme-light-dark" size={20} color={theme.colors.accentText} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingLabel}>Aparência</Text>
                <Text style={styles.settingSub}>Claro, escuro ou igual ao do aparelho</Text>
              </View>
            </View>

            <View style={styles.appearanceSelector}>
              <TouchableOpacity
                style={[styles.appearanceOption, mode === 'light' && styles.appearanceOptionSelected]}
                onPress={() => setMode('light')}
                accessibilityRole="button"
                accessibilityState={{ selected: mode === 'light' }}
              >
                <MaterialCommunityIcons name="weather-sunny" size={18} color={mode === 'light' ? theme.colors.white : theme.colors.ink} />
                <Text style={[styles.appearanceOptionText, mode === 'light' && styles.appearanceOptionTextSelected]}>Claro</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.appearanceOption, mode === 'dark' && styles.appearanceOptionSelected]}
                onPress={() => setMode('dark')}
                accessibilityRole="button"
                accessibilityState={{ selected: mode === 'dark' }}
              >
                <MaterialCommunityIcons name="moon-waning-crescent" size={18} color={mode === 'dark' ? theme.colors.white : theme.colors.ink} />
                <Text style={[styles.appearanceOptionText, mode === 'dark' && styles.appearanceOptionTextSelected]}>Escuro</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.appearanceOption, mode === 'system' && styles.appearanceOptionSelected]}
                onPress={() => setMode('system')}
                accessibilityRole="button"
                accessibilityState={{ selected: mode === 'system' }}
              >
                <MaterialCommunityIcons name="theme-light-dark" size={18} color={mode === 'system' ? theme.colors.white : theme.colors.ink} />
                <Text style={[styles.appearanceOptionText, mode === 'system' && styles.appearanceOptionTextSelected]}>Sistema</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* SEÇÃO 2: CONFIGURAÇÕES DE LOGIN E SEGURANÇA */}
          <Text style={styles.sectionTitle}>Acesso e segurança de login</Text>
          <View style={styles.sectionCard}>
            <TouchableOpacity style={styles.settingRow} onPress={handleCopyUsername}>
              <View style={styles.settingIconBox}>
                <MaterialCommunityIcons name="card-account-details-outline" size={20} color={theme.colors.accentText} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingLabel}>Login com @username</Text>
                <Text style={styles.settingSub}>Entre digitando @{user?.username} + sua senha</Text>
              </View>
              <MaterialCommunityIcons name="content-copy" size={18} color={theme.colors.secondary} />
            </TouchableOpacity>

            <View style={styles.rowDivider} />

            <TouchableOpacity
              style={styles.settingRow}
              onPress={() => {
                setNewEmail(user?.email || '');
                setEmailCurrentPass('');
                setEmailModal(true);
              }}
            >
              <View style={styles.settingIconBox}>
                <MaterialCommunityIcons name="email-edit-outline" size={20} color={theme.colors.accentText} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingLabel}>E-mail de Login</Text>
                <Text style={styles.settingSub} numberOfLines={1}>{user?.email || 'Não informado'}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.secondary} />
            </TouchableOpacity>

            <View style={styles.rowDivider} />

            {hasPasswordProvider && (
              <>
                <TouchableOpacity
                  style={styles.settingRow}
                  onPress={() => {
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                    setPasswordModal(true);
                  }}
                >
                  <View style={styles.settingIconBox}>
                    <MaterialCommunityIcons name="lock-check-outline" size={20} color={theme.colors.accentText} />
                  </View>
                  <View style={styles.settingTextCol}>
                    <Text style={styles.settingLabel}>Alterar Senha</Text>
                    <Text style={styles.settingSub}>Atualize sua senha confirmando a senha atual</Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.secondary} />
                </TouchableOpacity>

                <View style={styles.rowDivider} />
              </>
            )}

            <TouchableOpacity
              style={styles.settingRow}
              onPress={handleSendPasswordResetEmail}
              disabled={sendingReset}
            >
              <View style={styles.settingIconBox}>
                <MaterialCommunityIcons name="email-lock-outline" size={20} color={theme.colors.accentText} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingLabel}>Redefinir Senha por E-mail</Text>
                <Text style={styles.settingSub}>
                  {hasGoogleProvider
                    ? 'Crie ou redefina uma senha para entrar também com @username'
                    : 'Enviar link de recuperação para seu e-mail'}
                </Text>
              </View>
              {sendingReset ? (
                <ActivityIndicator size="small" color={theme.colors.accentText} accessibilityLabel="Enviando e-mail de redefinição" />
              ) : (
                <MaterialCommunityIcons name="send-outline" size={19} color={theme.colors.secondary} />
              )}
            </TouchableOpacity>
          </View>

          {/* SEÇÃO 3: ADMINISTRAÇÃO (APENAS ADMIN) */}
          {user?.role === 'admin' && (
            <>
              <Text style={styles.sectionTitle}>Moderação</Text>
              <View style={styles.sectionCard}>
                <TouchableOpacity
                  style={styles.settingRow}
                  onPress={() => navigation.navigate('Admin')}
                >
                  <View style={styles.settingIconBox}>
                    <MaterialCommunityIcons name="shield-crown-outline" size={20} color={theme.colors.accentText} />
                  </View>
                  <View style={styles.settingTextCol}>
                    <Text style={styles.settingLabel}>Painel do Administrador</Text>
                    <Text style={styles.settingSub}>Gerenciar contas cadastradas na plataforma</Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.secondary} />
                </TouchableOpacity>
              </View>
            </>
          )}

          {/* SEÇÃO 4: SESSÃO */}
          <Text style={styles.sectionTitle}>Sessão</Text>
          <View style={styles.sectionCard}>
            <TouchableOpacity style={styles.settingRow} onPress={confirmLogout}>
              <View style={[styles.settingIconBox, { backgroundColor: 'rgba(179, 38, 30, 0.12)' }]}>
                <MaterialCommunityIcons name="logout" size={20} color={theme.colors.danger} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={[styles.settingLabel, { color: theme.colors.danger }]}>Sair da Conta</Text>
                <Text style={styles.settingSub}>Encerrar sessão de @{user?.username} neste aparelho</Text>
              </View>
            </TouchableOpacity>
          </View>

          <Text style={styles.versionFooter}>DressCode Social PWA • @{user?.username}</Text>
        </ScrollView>

        {/* MODAL: ALTERAR @USERNAME */}
        <Modal visible={usernameModal} animationType="slide" transparent onRequestClose={() => setUsernameModal(false)}>
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setUsernameModal(false)} />
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheet}>
              <View style={styles.dragHandle} />
                <Text style={styles.modalTitle}>Alterar @username</Text>
                <Text style={styles.modalHint}>
                  Seu @username identifica seu perfil nos looks e também funciona para entrar na conta na tela de Login.
                </Text>

                <Text style={styles.fieldLabel}>Novo @username</Text>
                <View style={styles.modalInputRow}>
                  <Text style={styles.atPrefix}>@</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="novo.username"
                    placeholderTextColor={theme.colors.secondary}
                    value={newUsername}
                    onChangeText={(t) => setNewUsername(sanitizeUsernameInput(t))}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={30}
                    returnKeyType="done"
                    onSubmitEditing={handleSaveUsername}
                  />
                </View>

                <View style={styles.modalActions}>
                  <TouchableOpacity onPress={() => setUsernameModal(false)} disabled={savingUsername} style={styles.cancelBtn}>
                    <Text style={styles.cancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.saveBtn} onPress={handleSaveUsername} disabled={savingUsername}>
                    {savingUsername ? (
                      <ActivityIndicator size="small" color={theme.colors.white} accessibilityLabel="Salvando @username" />
                    ) : (
                      <Text style={styles.saveBtnText}>Salvar @</Text>
                    )}
                  </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>

        {/* MODAL: ALTERAR E-MAIL DE LOGIN */}
        <Modal visible={emailModal} animationType="slide" transparent onRequestClose={() => setEmailModal(false)}>
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setEmailModal(false)} />
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheet}>
              <View style={styles.dragHandle} />
                <Text style={styles.modalTitle}>Alterar E-mail de Login</Text>
                <Text style={styles.modalHint}>
                  Enviaremos um link de verificação para o novo endereço antes de concluir a troca.
                </Text>

                <Text style={styles.fieldLabel}>Novo e-mail</Text>
                <View style={[styles.modalInputRow, { marginBottom: 12 }]}>
                  <MaterialCommunityIcons name="email-outline" size={20} color={theme.colors.secondary} style={{ marginRight: 10 }} />
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Novo e-mail"
                    placeholderTextColor={theme.colors.secondary}
                    value={newEmail}
                    onChangeText={setNewEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                  />
                </View>

                <Text style={styles.fieldLabel}>Senha atual</Text>
                <View style={styles.modalInputRow}>
                  <MaterialCommunityIcons name="lock-outline" size={20} color={theme.colors.secondary} style={{ marginRight: 10 }} />
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Confirme sua senha atual"
                    placeholderTextColor={theme.colors.secondary}
                    secureTextEntry
                    value={emailCurrentPass}
                    onChangeText={setEmailCurrentPass}
                    returnKeyType="done"
                    onSubmitEditing={handleSaveEmail}
                  />
                </View>

                <View style={styles.modalActions}>
                  <TouchableOpacity onPress={() => setEmailModal(false)} disabled={savingEmail} style={styles.cancelBtn}>
                    <Text style={styles.cancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.saveBtn} onPress={handleSaveEmail} disabled={savingEmail}>
                    {savingEmail ? (
                      <ActivityIndicator size="small" color={theme.colors.white} accessibilityLabel="Solicitando troca de e-mail" />
                    ) : (
                      <Text style={styles.saveBtnText}>Continuar</Text>
                    )}
                  </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>

        {/* MODAL: ALTERAR SENHA */}
        <Modal visible={passwordModal} animationType="slide" transparent onRequestClose={() => setPasswordModal(false)}>
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setPasswordModal(false)} />
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheet}>
              <View style={styles.dragHandle} />
                <Text style={styles.modalTitle}>Alterar Senha de Login</Text>
                <Text style={styles.modalHint}>
                  Para sua proteção, confirme sua senha atual antes de definir a nova.
                </Text>

                <Text style={styles.fieldLabel}>Senha atual</Text>
                <View style={[styles.modalInputRow, { marginBottom: 12 }]}>
                  <MaterialCommunityIcons name="lock-outline" size={20} color={theme.colors.secondary} style={{ marginRight: 10 }} />
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Senha atual"
                    placeholderTextColor={theme.colors.secondary}
                    secureTextEntry={!showPasswords}
                    value={currentPassword}
                    onChangeText={setCurrentPassword}
                  />
                  <TouchableOpacity onPress={() => setShowPasswords(!showPasswords)} style={{ padding: 6 }} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityLabel={showPasswords ? 'Ocultar senhas' : 'Mostrar senhas'}>
                    <MaterialCommunityIcons name={showPasswords ? 'eye-off-outline' : 'eye-outline'} size={20} color={theme.colors.secondary} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.fieldLabel}>Nova senha</Text>
                <View style={[styles.modalInputRow, { marginBottom: 12 }]}>
                  <MaterialCommunityIcons name="lock-plus-outline" size={20} color={theme.colors.secondary} style={{ marginRight: 10 }} />
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Nova senha (mín. 6 caracteres)"
                    placeholderTextColor={theme.colors.secondary}
                    secureTextEntry={!showPasswords}
                    value={newPassword}
                    onChangeText={setNewPassword}
                  />
                </View>

                <Text style={styles.fieldLabel}>Confirme a nova senha</Text>
                <View style={styles.modalInputRow}>
                  <MaterialCommunityIcons name="lock-check-outline" size={20} color={theme.colors.secondary} style={{ marginRight: 10 }} />
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Confirme a nova senha"
                    placeholderTextColor={theme.colors.secondary}
                    secureTextEntry={!showPasswords}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    returnKeyType="done"
                    onSubmitEditing={handleSavePassword}
                  />
                </View>

                <View style={styles.modalActions}>
                  <TouchableOpacity onPress={() => setPasswordModal(false)} disabled={savingPassword} style={styles.cancelBtn}>
                    <Text style={styles.cancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.saveBtn} onPress={handleSavePassword} disabled={savingPassword}>
                    {savingPassword ? (
                      <ActivityIndicator size="small" color={theme.colors.white} accessibilityLabel="Atualizando senha" />
                    ) : (
                      <Text style={styles.saveBtnText}>Atualizar Senha</Text>
                    )}
                  </TouchableOpacity>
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
  outerContainer: { flex: 1, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' },
  responsiveContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    backgroundColor: theme.colors.paper,
    position: 'relative',
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'web' ? 16 : (Platform.OS === 'ios' ? 50 : 35),
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.line,
    backgroundColor: theme.colors.paper,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', minHeight: 44, minWidth: 44 },
  backText: { color: theme.colors.accentText, fontSize: 16, marginLeft: 4 },
  headerTitle: { color: theme.colors.ink, fontSize: 17, fontWeight: '700', flex: 1, textAlign: 'center' },
  scrollContent: { padding: 18, paddingBottom: 48 },
  accountSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.line,
    marginBottom: 22,
    gap: 14,
  },
  accountAvatarWrap: {
    width: 58,
    height: 58,
    borderRadius: theme.radius.sm,
    borderWidth: 2,
    borderColor: theme.colors.accent,
    overflow: 'hidden',
    backgroundColor: theme.colors.paper,
    justifyContent: 'center',
    alignItems: 'center',
  },
  accountAvatar: { width: '100%', height: '100%' },
  accountName: { color: theme.colors.ink, fontSize: 16, fontWeight: '700' },
  accountHandle: { color: theme.colors.accentText, fontSize: 13, marginTop: 2 },
  providerBadgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  providerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.lilacBg,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  providerBadgeText: { color: theme.colors.accentText, fontSize: 12, fontWeight: '600' },
  sectionTitle: {
    color: theme.colors.secondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    marginLeft: 4,
  },
  sectionCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
    marginBottom: 22,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 14,
    gap: 12,
  },
  settingIconBox: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.lilacBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  settingTextCol: { flex: 1 },
  settingLabel: { color: theme.colors.ink, fontSize: 14, fontWeight: '600' },
  settingSub: { color: theme.colors.secondary, fontSize: 12, marginTop: 2, lineHeight: 16 },
  appearanceSelector: {
    flexDirection: 'row',
    backgroundColor: theme.colors.paper,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
    padding: 4,
    gap: 4,
    marginHorizontal: 15,
    marginTop: 4,
    marginBottom: 14,
  },
  appearanceOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: theme.radius.sm,
    gap: 6,
  },
  appearanceOptionSelected: { backgroundColor: theme.colors.purple },
  appearanceOptionText: { color: theme.colors.ink, fontSize: 13, fontWeight: '600' },
  appearanceOptionTextSelected: { color: theme.colors.white },
  switchStateText: { color: theme.colors.secondary, fontSize: 12, fontWeight: '600' },
  rowDivider: { height: 1, backgroundColor: theme.colors.line, marginLeft: 63 },
  versionFooter: { color: theme.colors.secondary, fontSize: 12, textAlign: 'center', marginTop: 6 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(5, 2, 10, 0.68)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '72%',
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: theme.colors.line,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.line,
    alignSelf: 'center',
    marginBottom: 10,
  },
  fieldLabel: { color: theme.colors.secondary, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  modalTitle: { color: theme.colors.ink, fontSize: 19, fontWeight: 'bold', marginBottom: 8 },
  modalHint: { color: theme.colors.secondary, fontSize: 13, lineHeight: 19, marginBottom: 18 },
  modalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.paper,
    borderRadius: theme.radius.md,
    height: 50,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  atPrefix: { color: theme.colors.accentText, fontSize: 17, fontWeight: '700', marginRight: 6 },
  modalInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    color: theme.colors.ink,
    fontSize: 16,
    outlineStyle: 'none',
    backgroundColor: 'transparent',
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 20, marginTop: 22 },
  cancelBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  cancelText: { color: theme.colors.secondary, fontWeight: 'bold', fontSize: 14 },
  saveBtn: {
    backgroundColor: theme.colors.purple,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: theme.radius.md,
    minWidth: 100,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { color: theme.colors.white, fontWeight: 'bold', fontSize: 14 },
  });
}
