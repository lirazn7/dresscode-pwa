import React from 'react';
import { View } from 'react-native';
import theme from '../theme';

// Placeholder de carregamento (skeleton) no tema claro — P1-14.
// Uso: <Skeleton width="100%" height={120} borderRadius={16} />
// Para uma linha-arquivo: <Skeleton width={96} height={96} borderRadius={8} />
// + <Skeleton width="60%" height={14} /> e <Skeleton width="40%" height={12} />.
export default function Skeleton({ width = '100%', height = 16, borderRadius = theme.radius.sm, style }) {
  return (
    <View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: theme.colors.lilacBg,
        },
        style,
      ]}
    />
  );
}
