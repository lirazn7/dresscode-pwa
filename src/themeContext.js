// Provedor de tema (claro / escuro / sistema) do DressCode.
// Uso nas telas e componentes:
//   import { useTheme } from '../themeContext';   // a partir de src/
//   import { useTheme } from './themeContext';    // a partir de App.js
//   const theme = useTheme(); // { colors, spacing, radius, typography,
//                             //   shadows, isDark, mode, setMode }
// A escolha é persistida em AsyncStorage (@dresscode_theme) e o padrão é
// 'system', que segue o aparelho via Appearance (com listener: se o usuário
// trocar o tema do celular com o app aberto, o app acompanha).
// Não há nenhuma lógica de back-end aqui.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { lightColors, darkColors, spacing, radius, typography, shadows } from './theme';

export const THEME_STORAGE_KEY = '@dresscode_theme';
export const THEME_MODES = ['light', 'dark', 'system'];

function isValidMode(value) {
  return value === 'light' || value === 'dark' || value === 'system';
}

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [mode, setModeState] = useState('system');
  const [systemScheme, setSystemScheme] = useState(() => Appearance.getColorScheme() || 'light');

  // Carrega a escolha salva (se houver); sem ela, vale o padrão 'system'.
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (active && isValidMode(saved)) setModeState(saved);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Reage a mudanças do tema do sistema enquanto o app está aberto.
  useEffect(() => {
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme || 'light');
    });
    return () => subscription.remove();
  }, []);

  const setMode = useCallback((nextMode) => {
    if (!isValidMode(nextMode)) return;
    setModeState(nextMode);
    AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch(() => {});
  }, []);

  const isDark = mode === 'dark' || (mode === 'system' && systemScheme === 'dark');

  const value = useMemo(
    () => ({
      colors: isDark ? darkColors : lightColors,
      spacing,
      radius,
      typography,
      shadows,
      isDark,
      mode,
      setMode,
    }),
    [isDark, mode, setMode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) {
    throw new Error('useTheme() precisa estar dentro de <ThemeProvider>.');
  }
  return theme;
}
