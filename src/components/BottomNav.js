import React from 'react';
import { View, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../contexts/AuthContext';
import theme from '../theme';

/**
 * Barra de navegação inferior — redesign "Arquivo de ateliê".
 * Fixa, full-width, 64px, fundo surface, borda superior de 1px.
 * Ativo = ícone preenchido + traço 16x2 em acento (não bolinha).
 * Botão + central: círculo 48px roxo #2E1B69, sem gradiente e sem protrusão.
 * Avatar do perfil: quadrado roxo, sem anel colorido.
 * Lógica de navegação/onReselect idêntica à anterior — só muda o visual.
 */
export default function BottomNav({ activeTab, onReselect }) {
  const navigation = useNavigation();
  const { user } = useAuth();

  const handleTabPress = (tabName) => {
    if (tabName === activeTab) {
      onReselect?.();
      return;
    }

    if (tabName === 'Profile') {
      navigation.navigate('Profile', { profileUser: user, currentUser: user });
      return;
    }

    navigation.navigate(tabName);
  };

  const isVitrine = activeTab === 'Vitrine';
  const isSearch = activeTab === 'Search';
  const isCloset = activeTab === 'Closet';
  const isProfile = activeTab === 'Profile';

  const tab = (name, active, label, icon, iconActive) => (
    <TouchableOpacity
      style={styles.tabBtn}
      onPress={() => handleTabPress(name)}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <MaterialCommunityIcons
        name={active ? iconActive : icon}
        size={24}
        color={active ? theme.colors.accentSoft : theme.colors.muted}
      />
      {active && <View style={styles.activeBar} />}
    </TouchableOpacity>
  );

  return (
    <View style={styles.bottomNavContainer} pointerEvents="box-none">
      <View style={styles.bottomNav}>
        {tab('Vitrine', isVitrine, 'Ir para a Vitrine', 'view-grid-outline', 'view-grid')}
        {tab('Search', isSearch, 'Buscar usuários', 'magnify', 'magnify')}

        <TouchableOpacity
          style={styles.centerAddBtn}
          onPress={() => navigation.navigate('CreatePost', { user })}
          activeOpacity={0.88}
          accessibilityRole="button"
          accessibilityLabel="Publicar novo look"
        >
          <View style={styles.addBtn}>
            <MaterialCommunityIcons name="plus" size={28} color="#fff" />
          </View>
        </TouchableOpacity>

        {tab('Closet', isCloset, 'Abrir Meu Closet', 'hanger', 'hanger')}

        <TouchableOpacity
          style={styles.tabBtn}
          onPress={() => handleTabPress('Profile')}
          accessibilityRole="button"
          accessibilityLabel="Ir para Meu Perfil"
        >
          {user?.avatar_url ? (
            <View style={[styles.navAvatar, isProfile && styles.navAvatarActive]}>
              <Image source={{ uri: user.avatar_url }} style={styles.navAvatarImg} />
            </View>
          ) : (
            <MaterialCommunityIcons
              name={isProfile ? 'account' : 'account-outline'}
              size={24}
              color={isProfile ? theme.colors.accentSoft : theme.colors.muted}
            />
          )}
          {isProfile && <View style={styles.activeBar} />}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottomNavContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  bottomNav: {
    flexDirection: 'row',
    width: '100%',
    height: 64,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.lineDark,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
  },
  tabBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    cursor: 'pointer',
  },
  // Indicador de aba ativa: traço 16x2 em acento (substitui a bolinha de 4px).
  activeBar: {
    position: 'absolute',
    bottom: 2,
    width: 16,
    height: 2,
    borderRadius: 1,
    backgroundColor: theme.colors.accent,
  },
  centerAddBtn: {
    cursor: 'pointer',
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.colors.purple,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navAvatar: {
    width: 28,
    height: 28,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: theme.colors.purple,
  },
  navAvatarActive: {
    borderWidth: 2,
    borderColor: theme.colors.accentSoft,
  },
  navAvatarImg: {
    width: '100%',
    height: '100%',
  },
});
