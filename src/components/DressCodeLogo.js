import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/**
 * Monograma DC minimalista aprovado pelo dono.
 * D e C geométricos, sem serifa, mesma altura (32 unidades) e mesmo
 * traço (strokeWidth 4.5), lendo como um símbolo só. Não é a logo
 * antiga (cabide ornamentado).
 *
 * Geometria (viewBox 0 0 72 40):
 * - D: vertical em x=6, topo/base y=4/36, arco à direita até x=36.
 * - C: arco de raio 13 centrado em (51.75, 20), abertura à direita,
 *   extremidades em (62, 12) e (62, 28) — mesma altura do D.
 * Props: size (largura do monograma), color, showWordmark.
 */
export default function DressCodeLogo({ size = 72, color = '#2E1B69', showWordmark = false, wordmarkColor }) {
  const height = (size * 40) / 72;
  return (
    <View style={[styles.wrap, showWordmark && styles.wrapWordmark]}>
      <Svg width={size} height={height} viewBox="0 0 72 40" accessibilityRole="image" accessibilityLabel="DressCode">
        <Path
          d="M6 4 H20 A16 16 0 0 1 20 36 H6 Z"
          fill="none"
          stroke={color}
          strokeWidth={4.5}
          strokeLinejoin="round"
        />
        <Path
          d="M62 12 A13 13 0 1 0 62 28"
          fill="none"
          stroke={color}
          strokeWidth={4.5}
          strokeLinecap="round"
        />
      </Svg>
      {showWordmark ? (
        <Text style={[styles.wordmark, { color: wordmarkColor || color }]}>DressCode</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  wrapWordmark: { gap: 4 },
  wordmark: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.4,
    fontFamily: 'Inter, system-ui, sans-serif',
  },
});
