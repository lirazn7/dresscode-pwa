import React, { useEffect, useMemo, useRef } from 'react';
import { View, Text, Image, StyleSheet, Animated } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../themeContext';
import { PressFeedback, useReducedMotion } from '../motion';

/**
 * Barra de navegação inferior — redesign "Arquivo de ateliê".
 * Fixa, full-width, 64px, fundo papel claro, borda superior de 1px (line).
 * Ativo = ícone preenchido + traço 16x2 em acento (não bolinha).
 * Rótulo de texto 10px sob cada ícone (o botão + central continua só ícone).
 * Botão + central: círculo 48px roxo #2E1B69, sem gradiente e sem protrusão.
 * Avatar do perfil: quadrado roxo, sem anel colorido.
 * Lógica de navegação/onReselect idêntica à anterior — só muda o visual.
 * Motion: abas e botão + usam PressFeedback (scale 0.96 no press); o traço
 * da aba ativa anima opacity + scaleX com spring ao trocar de aba
 * (estado final imediato quando reduced motion está ativo).
 */
function ActiveBar({ active }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const reduceMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(active ? 1 : 0);
      return;
    }
    Animated.spring(progress, {
      toValue: active ? 1 : 0,
      useNativeDriver: true,
    }).start();
  }, [active, reduceMotion, progress]);

  return (
    <Animated.View
      style={[
        styles.activeBar,
        {
          opacity: progress,
          transform: [{ scaleX: progress }],
        },
      ]}
    />
  );
}

export default function BottomNav({ activeTab, onReselect }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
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

  const tab = (name, active, label, shortLabel, icon, iconActive) => (
    <PressFeedback
      style={styles.tabBtn}
      onPress={() => handleTabPress(name)}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <MaterialCommunityIcons
        name={active ? iconActive : icon}
        size={20}
        color={active ? theme.colors.accentText : theme.colors.purpleText}
      />
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{shortLabel}</Text>
      <ActiveBar active={active} />
    </PressFeedback>
  );

  return (
    <View style={styles.bottomNavContainer} pointerEvents="box-none">
      <View style={styles.bottomNav}>
        {tab('Vitrine', isVitrine, 'Ir para a Vitrine', 'Vitrine', 'view-grid-outline', 'view-grid')}
        {tab('Search', isSearch, 'Buscar usuários', 'Busca', 'magnify', 'magnify')}

        <PressFeedback
          onPress={() => navigation.navigate('CreatePost', { user })}
          accessibilityRole="button"
          accessibilityLabel="Publicar novo look"
        >
          <View style={styles.addBtn}>
            <MaterialCommunityIcons name="plus" size={28} color={theme.colors.white} />
          </View>
        </PressFeedback>

        {tab('Closet', isCloset, 'Abrir Meu Closet', 'Closet', 'hanger', 'hanger')}

        <PressFeedback
          style={styles.tabBtn}
          onPress={() => handleTabPress('Profile')}
          accessibilityRole="button"
          accessibilityLabel="Ir para Meu Perfil"
        >
          {user?.avatar_url ? (
            <View style={styles.navAvatar}>
              <Image source={{ uri: user.avatar_url }} style={styles.navAvatarImg} />
            </View>
          ) : (
            <MaterialCommunityIcons
              name={isProfile ? 'account' : 'account-outline'}
              size={20}
              color={isProfile ? theme.colors.accentText : theme.colors.purpleText}
            />
          )}
          <Text style={[styles.tabLabel, isProfile && styles.tabLabelActive]}>Perfil</Text>
          <ActiveBar active={isProfile} />
        </PressFeedback>
      </View>
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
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
    backgroundColor: theme.colors.paper,
    borderTopWidth: 1,
    borderTopColor: theme.colors.line,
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
  },
  tabLabel: {
    fontSize: 10,
    lineHeight: 12,
    marginTop: 2,
    color: theme.colors.secondary,
  },
  tabLabelActive: {
    color: theme.colors.accentText,
    fontWeight: '700',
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
  navAvatarImg: {
    width: '100%',
    height: '100%',
  },
  });
}
}
