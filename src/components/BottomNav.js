import React from 'react';
import { View, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../contexts/AuthContext';

/**
 * Barra de navegação inferior padronizada com o tamanho exato da Vitrine (height: 65, bottom: 20, + 56x56).
 * Implementa lógica de rede social:
 * - Troca direta entre Vitrine, Search, Closet e Meu Perfil sem duplicar telas;
 * - Se o usuário já está na aba ativa e passa `onReselect`, rola a lista de volta ao topo;
 * - Se está visitando o perfil de outra pessoa, tocar no ícone de Perfil leva ao próprio perfil.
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

  return (
    <View style={styles.bottomNavContainer} pointerEvents="box-none">
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.tabBtn}
          onPress={() => handleTabPress('Vitrine')}
          accessibilityRole="button"
          accessibilityLabel="Ir para a Vitrine"
        >
          <MaterialCommunityIcons
            name={isVitrine ? 'view-grid' : 'view-grid-outline'}
            size={26}
            color={isVitrine ? '#ddb7ff' : '#978d9d'}
          />
          {isVitrine && <View style={styles.activeDot} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabBtn}
          onPress={() => handleTabPress('Search')}
          accessibilityRole="button"
          accessibilityLabel="Buscar usuários"
        >
          <MaterialCommunityIcons
            name="magnify"
            size={26}
            color={isSearch ? '#ddb7ff' : '#978d9d'}
          />
          {isSearch && <View style={styles.activeDot} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.centerAddBtn}
          onPress={() => navigation.navigate('CreatePost', { user })}
          activeOpacity={0.88}
          accessibilityRole="button"
          accessibilityLabel="Publicar novo look"
        >
          <LinearGradient colors={['#ba7ef4', '#4b0082']} style={styles.addBtnGradient}>
            <MaterialCommunityIcons name="plus" size={32} color="#fff" />
          </LinearGradient>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabBtn}
          onPress={() => handleTabPress('Closet')}
          accessibilityRole="button"
          accessibilityLabel="Abrir Meu Closet"
        >
          <MaterialCommunityIcons
            name="hanger"
            size={26}
            color={isCloset ? '#ddb7ff' : '#978d9d'}
          />
          {isCloset && <View style={styles.activeDot} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabBtn}
          onPress={() => handleTabPress('Profile')}
          accessibilityRole="button"
          accessibilityLabel="Ir para Meu Perfil"
        >
          {user?.avatar_url ? (
            <View style={[styles.navAvatarRing, isProfile && styles.navAvatarRingActive]}>
              <Image source={{ uri: user.avatar_url }} style={styles.navAvatarImg} />
            </View>
          ) : (
            <MaterialCommunityIcons
              name={isProfile ? 'account' : 'account-outline'}
              size={26}
              color={isProfile ? '#ddb7ff' : '#978d9d'}
            />
          )}
          {isProfile && <View style={styles.activeDot} />}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottomNavContainer: {
    position: 'absolute',
    bottom: 20,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  bottomNav: {
    flexDirection: 'row',
    width: '92%',
    height: 65,
    backgroundColor: 'rgba(22, 13, 34, 0.95)',
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 10,
  },
  tabBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    cursor: 'pointer',
  },
  activeDot: {
    position: 'absolute',
    bottom: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#ddb7ff',
  },
  centerAddBtn: {
    marginTop: -30,
    cursor: 'pointer',
  },
  addBtnGradient: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#131313',
  },
  navAvatarRing: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(186, 126, 244, 0.55)',
    overflow: 'hidden',
    backgroundColor: '#131313',
  },
  navAvatarRingActive: {
    borderColor: '#ddb7ff',
    borderWidth: 2,
  },
  navAvatarImg: {
    width: '100%',
    height: '100%',
  },
});
