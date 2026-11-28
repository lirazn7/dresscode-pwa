import { Platform } from 'react-native';

/**
 * Converte e compacta qualquer URI de imagem selecionada (Web blob:/data: ou arquivo Mobile)
 * para uma Data URL Base64 otimizada para caber com folga no limite de 1 MB por documento do Firestore.
 */
export async function encodeUriToBase64DataUrl(
  uri,
  { maxDimension = 920, quality = 0.65 } = {}
) {
  if (!uri) {
    throw new Error('URI de imagem vazia.');
  }

  if (Platform.OS === 'web') {
    return compressWebImageToDataUrl(uri, maxDimension, quality);
  }

  // Fallback nativo para Android / iOS (Expo Go / Build nativa)
  const FileSystem = require('expo-file-system/legacy');
  const base64Data = await FileSystem.readAsStringAsync(uri, {
    encoding: 'base64',
  });
  const cleanBase64 = base64Data.replace(/(?:\r\n|\r|\n)/g, '');
  const ext = uri.substring(uri.lastIndexOf('.') + 1).toLowerCase();
  const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';
  return `data:${mimeType};base64,${cleanBase64}`;
}

function compressWebImageToDataUrl(uri, maxDimension, quality) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);

        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#131313';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => {
      reject(new Error('Não foi possível processar a imagem selecionada no navegador.'));
    };

    img.src = uri;
  });
}
