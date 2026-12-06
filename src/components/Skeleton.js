import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { useTheme } from '../themeContext';
import { motionTokens, useReducedMotion } from '../motion';

// Placeholder de carregamento (skeleton) no tema claro — P1-14.
// Uso: <Skeleton width="100%" height={120} borderRadius={16} />
// Para uma linha-arquivo: <Skeleton width={96} height={96} borderRadius={8} />
// + <Skeleton width="60%" height={14} /> e <Skeleton width="40%" height={12} />.
// Shimmer em loop na opacity (0.55→1); estático se reduced motion.
export default function Skeleton({ width = '100%', height = 16, borderRadius, style }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const resolvedBorderRadius = borderRadius ?? theme.radius.sm;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      return undefined;
    }
    const shimmer = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: motionTokens.durations.shimmer / 2,
          easing: motionTokens.easings.shimmer,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.55,
          duration: motionTokens.durations.shimmer / 2,
          easing: motionTokens.easings.shimmer,
          useNativeDriver: true,
        }),
      ]),
    );
    // Começa do piso do shimmer para o primeiro ciclo não saltar.
    opacity.setValue(0.55);
    shimmer.start();
    return () => shimmer.stop();
  }, [reduced, opacity]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: resolvedBorderRadius,
          backgroundColor: theme.colors.lilacBg,
          opacity,
        },
        style,
      ]}
    />
  );
}
