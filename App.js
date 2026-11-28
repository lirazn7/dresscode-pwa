import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, Platform } from 'react-native';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import SearchScreen from './src/screens/SearchScreen';

import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import StylistChat from './src/components/StylistChat';
import WebAlertBridge from './src/components/WebAlertBridge';
import PWAInstallPrompt from './src/components/PWAInstallPrompt';

import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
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
      Register: 'cadastro',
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
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
    </Stack.Navigator>
  );
}

function AppStack({ currentRouteName }) {
  return (
    <>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="Vitrine" component={VitrineScreen} />
        <Stack.Screen name="Search" component={SearchScreen} />
        <Stack.Screen name="Closet" component={ClosetScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="ClosetMain" component={ClosetMainScreen} />
        <Stack.Screen name="ClosetCategory" component={ClosetCategoryScreen} />
        <Stack.Screen
          name="CreatePost"
          component={CreatePostScreen}
          options={{ animation: 'slide_from_bottom' }}
        />
        <Stack.Screen
          name="Settings"
          component={SettingsScreen}
          options={{ animation: 'slide_from_right' }}
        />
        <Stack.Screen name="Admin" component={AdminScreen} />
        <Stack.Screen name="SetUsername" component={SetUsernameScreen} />
      </Stack.Navigator>
      <StylistChat currentRouteName={currentRouteName} />
    </>
  );
}

function Routes() {
  const { user, loadingContext } = useAuth();
  const navigationRef = useNavigationContainerRef();
  const [currentRouteName, setCurrentRouteName] = useState('Vitrine');

  if (loadingContext) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a050f' }}>
        <ActivityIndicator size="large" color="#ed85ff" />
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

export default function App() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const styleId = 'dresscode-web-ux-fixes';
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      input, textarea, select, button {
        outline: none !important;
        outline-width: 0 !important;
        outline-style: none !important;
        box-shadow: none !important;
        -webkit-tap-highlight-color: transparent;
      }
      input, textarea {
        min-width: 0 !important;
        max-width: 100% !important;
      }
      input:focus, textarea:focus, input:focus-visible, textarea:focus-visible {
        outline: none !important;
        outline-width: 0 !important;
        box-shadow: none !important;
      }
      input:-webkit-autofill,
      input:-webkit-autofill:hover,
      input:-webkit-autofill:focus,
      input:-webkit-autofill:active {
        -webkit-box-shadow: 0 0 0 1000px #160d22 inset !important;
        box-shadow: 0 0 0 1000px #160d22 inset !important;
        -webkit-text-fill-color: #e5e2e1 !important;
        caret-color: #ddb7ff !important;
        transition: background-color 600000s ease-in-out 0s;
      }
    `;
    document.head.appendChild(style);
  }, []);

  return (
    <AuthProvider>
      <WebAlertBridge />
      <PWAInstallPrompt />
      <Routes />
    </AuthProvider>
  );
}
