# 👗 DressCode — Versão PWA (Web & Mobile Instalável)

Versão **Progressive Web App (PWA)** do **DressCode**, mantendo **100% da interface original mobile** (Vitrine de looks, Closet inteligente, Perfil, Busca, Painel Admin e Assistente de Moda com IA), adaptada para rodar direto no navegador de smartphones Android/iOS e computadores, com instalação na tela inicial.

---

## O que foi adaptado do Mobile para o PWA

1. **Compactação de Fotos via HTML5 Canvas (`src/utils/imageHelper.js`):**
   - Substitui o `expo-file-system/legacy` nos navegadores, redimensionando e comprimindo uploads da Vitrine, Avatar e Closet para caberem com folga no limite de `1 MB` por documento do Cloud Firestore.
2. **Modais Nativos de Alerta no Tema DressCode (`src/components/WebAlertBridge.js`):**
   - Intercepta `Alert.alert` na Web exibindo cartões roxo/dark (`#160d22` / `#ddb7ff`) e disparando corretamente todos os botões de ação e confirmação.
3. **Autenticação Google Web via Popup (`src/services/authService.js`):**
   - Usa `signInWithPopup` nativo do Firebase Auth no navegador sem travar quando `GOOGLE_WEB_CLIENT_ID` não está preenchido.
4. **Enquadramento Mobile Perfeito em Qualquer Tela (`maxWidth: 480px`):**
   - Todas as grades de 2 colunas (`Profile`, `Closet`, `PostCard`) foram ajustadas para respeitar a largura máxima de `480px` mesmo em monitores grandes.
5. **Recursos Completos de PWA (`public/` + `PWAInstallPrompt.js`):**
   - Manifesto instalável (`manifest.json`), `Service Worker` (`sw.js`), meta tags de tela cheia para iOS/Android e banner nativo de instalação.

---

## Como Rodar Localmente

1. Crie um arquivo `.env` na raiz copiando de `.env.example` com suas chaves do projeto Firebase (`dressc0de`):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Instale as dependências e inicie o servidor Web:
   ```powershell
   npm.cmd install
   npm.cmd run web
   ```

---

## Como Gerar Build Estática e Publicar de Graça

Para gerar a pasta `dist/` otimizada do PWA:

```powershell
npm.cmd run build:pwa
```

Você pode publicar a pasta `dist/` gratuitamente em:
- **Firebase Hosting** *(já pré-configurado em `firebase.json` e `.firebaserc`)*: `npx firebase deploy --only hosting`
- **Vercel** *(já pré-configurado em `vercel.json`)*: basta importar o repositório na Vercel
- **Render Static Site**: `Build Command: npm install && npm run build:pwa` e `Publish Directory: dist`
