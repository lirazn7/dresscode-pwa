import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, Platform } from 'react-native';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import SearchScreen from './src/screens/SearchScreen';

import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { useTheme, ThemeProvider } from './src/themeContext';
import { motionTokens } from './src/motion';
import StylistChat from './src/components/StylistChat';
import WebAlertBridge from './src/components/WebAlertBridge';
import PWAInstallPrompt from './src/components/PWAInstallPrompt';

import LoginScreen from './src/screens/LoginScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import VitrineScreen from './src/screens/VitrineScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import ClosetScreen from './src/screens/ClosetScreen';
import ClosetMainScreen from './src/screens/ClosetMainScreen';
import ClosetCategoryScreen from './src/screens/ClosetCategoryScreen';
import CreatePostScreen from './src/screens/CreatePostScreen';
import AdminScreen from './src/screens/AdminScreen';
import SetUsernameScreen from './src/screens/SetUsernameScreen';
import SettingsScreen from './src/screens/SettingsScreen';

const Stack = createNativeStackNavigator();

const linking = {
  prefixes: ['dresscode://'],
  config: {
    screens: {
      Login: 'login',
      ForgotPassword: 'recuperar-senha',
      Vitrine: '',
      Search: 'buscar',
      CreatePost: 'novo-look',
      Closet: 'closet',
      ClosetMain: 'meu-closet',
      ClosetCategory: 'colecao',
      Profile: 'perfil',
      Settings: 'configuracoes',
      Admin: 'admin',
      SetUsername: 'definir-username',
    },
  },
};

function AuthStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        animationDuration: motionTokens.durations.transition,
      }}
    >
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
    </Stack.Navigator>
  );
}

function AppStack({ currentRouteName }) {
  return (
    <>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          animationDuration: motionTokens.durations.transition,
        }}
      >
        <Stack.Screen name="Vitrine" component={VitrineScreen} />
        <Stack.Screen name="Search" component={SearchScreen} />
        <Stack.Screen name="Closet" component={ClosetScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="ClosetMain" component={ClosetMainScreen} />
        <Stack.Screen name="ClosetCategory" component={ClosetCategoryScreen} />
        <Stack.Screen name="CreatePost" component={CreatePostScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="Admin" component={AdminScreen} />
        <Stack.Screen name="SetUsername" component={SetUsernameScreen} />
      </Stack.Navigator>
      <StylistChat currentRouteName={currentRouteName} />
    </>
  );
}

function Routes() {
  const { user, loadingContext } = useAuth();
  const theme = useTheme();
  const navigationRef = useNavigationContainerRef();
  const [currentRouteName, setCurrentRouteName] = useState('Vitrine');

  if (loadingContext) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.colors.paper }}>
        <ActivityIndicator size="large" color={theme.colors.accentText} />
      </View>
    );
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      onReady={() => setCurrentRouteName(navigationRef.getCurrentRoute()?.name || 'Vitrine')}
      onStateChange={() => setCurrentRouteName(navigationRef.getCurrentRoute()?.name || 'Vitrine')}
    >
      {user ? <AppStack currentRouteName={currentRouteName} /> : <AuthStack />}
    </NavigationContainer>
  );
}

// Reescreve o <style> de correções web sempre que o tema muda, para que
// foco e autofill acompanhem o modo claro/escuro.
function WebUxFixes() {
  const theme = useTheme();

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const styleId = 'dresscode-web-ux-fixes';
    let style = document.getElementById(styleId);
    if (!style) {
      style = document.createElement('style');
      style.id = styleId;
      document.head.appendChild(style);
    }
    style.textContent = `
      input, textarea, select, button {
        -webkit-tap-highlight-color: transparent;
      }
      input, textarea {
        min-width: 0 !important;
        max-width: 100% !important;
      }
      /* Foco visível em roxo (acessibilidade) — substitui o outline: none anterior */
      input:focus-visible, textarea:focus-visible, select:focus-visible, button:focus-visible {
        outline: 2px solid ${theme.colors.accentText} !important;
        outline-offset: 2px;
      }
      input:-webkit-autofill,
      input:-webkit-autofill:hover,
      input:-webkit-autofill:focus,
      input:-webkit-autofill:active {
        -webkit-box-shadow: 0 0 0 1000px ${theme.colors.card} inset !important;
        box-shadow: 0 0 0 1000px ${theme.colors.card} inset !important;
        -webkit-text-fill-color: ${theme.colors.ink} !important;
        caret-color: ${theme.colors.accentText} !important;
        transition: background-color 600000s ease-in-out 0s;
      }
    `;
  }, [theme]);

  return null;
}

export default function App() {
  return (
    <ThemeProvider>
      <WebUxFixes />
      <AuthProvider>
        <WebAlertBridge />
        <PWAInstallPrompt />
        <Routes />
      </AuthProvider>
    </ThemeProvider>
  );
}
