const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Limita workers paralelos do Metro para evitar estouro de memória ao compilar @firebase/firestore
config.maxWorkers = 2;

module.exports = config;
