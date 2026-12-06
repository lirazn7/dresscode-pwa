import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
} from 'react-native';

// Sistema compartilhado de motion do DressCode.
// Regras: só transform/opacity, nunca width/height/margin; sem dependências
// novas (só Animated/Easing de 'react-native'); tudo respeita
// prefers-reduced-motion / reduce motion do sistema.

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

export const motionTokens = {
  durations: {
    press: 120,
    fade: 200,
    transition: 250,
    enter: 300,
    exit: 180,
    stagger: 30,
    shimmer: 1200,
  },
  easings: {
    // ≈ power2.out
    easeOutQuad: Easing.out(Easing.quad),
    easeOutCubic: Easing.out(Easing.cubic),
    shimmer: Easing.inOut(Easing.sin),
  },
  // Spring para pops (ex.: volta do PressFeedback)
  spring: { friction: 7, tension: 90 },
};

// ---------------------------------------------------------------------------
// Reduced motion
// ---------------------------------------------------------------------------

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function getInitialReducedMotion() {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  }
  return false;
}

// Retorna true quando o usuário prefere movimento reduzido.
// Na web lê window.matchMedia('(prefers-reduced-motion: reduce)') com
// listener de mudança; no nativo usa AccessibilityInfo.isReduceMotionEnabled.
export function useReducedMotion() {
  const [reduced, setReduced] = useState(getInitialReducedMotion);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia(REDUCED_MOTION_QUERY);
      const onChange = (event) => setReduced(event.matches);
      setReduced(mq.matches);
      if (mq.addEventListener) {
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
      }
      // Fallback para navegadores antigos (Safari < 14)
      mq.addListener(onChange);
      return () => mq.removeListener(onChange);
    }

    let subscription;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (!cancelled) setReduced(enabled);
    });
    subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced,
    );
    return () => {
      cancelled = true;
      if (subscription && typeof subscription.remove === 'function') {
        subscription.remove();
      }
    };
  }, []);

  return reduced;
}

// ---------------------------------------------------------------------------
// FadeIn — entrada única no mount: opacity 0→1 + translateY y→0
// ---------------------------------------------------------------------------

export function FadeIn({ delay = 0, y = 10, duration = 300, children, style }) {
  const reduced = useReducedMotion();
  // Na web o estado inicial já é conhecido de forma síncrona, então o valor
  // inicial correto evita um flash do estado animado quando há reduced motion.
  const progress = useRef(
    new Animated.Value(getInitialReducedMotion() ? 1 : 0),
  ).current;

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return undefined;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: motionTokens.easings.easeOutCubic,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reduced, progress, duration, delay]);

  if (reduced) {
    // Estado final direto, sem animação.
    return <Animated.View style={style}>{children}</Animated.View>;
  }

  return (
    <Animated.View
      style={[
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [y, 0],
              }),
            },
          ],
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// PressFeedback — Pressable com escala 0.96 no pressIn e spring na volta
// ---------------------------------------------------------------------------

export function PressFeedback({
  children,
  style,
  onPressIn,
  onPressOut,
  ...pressableProps
}) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = (event) => {
    if (!reduced) {
      Animated.timing(scale, {
        toValue: 0.96,
        duration: motionTokens.durations.press,
        easing: motionTokens.easings.easeOutQuad,
        useNativeDriver: true,
      }).start();
    }
    if (onPressIn) onPressIn(event);
  };

  const handlePressOut = (event) => {
    if (!reduced) {
      Animated.spring(scale, {
        toValue: 1,
        friction: motionTokens.spring.friction,
        tension: motionTokens.spring.tension,
        useNativeDriver: true,
      }).start();
    }
    if (onPressOut) onPressOut(event);
  };

  // style pode ser função (recebe o estado do Pressable) ou objeto/array.
  // Em ambos os casos a escala é aplicada por cima, preservando qualquer
  // transform que o style original já tenha.
  const resolveStyle = (state) => {
    const base = typeof style === 'function' ? style(state) : style;
    const flat = StyleSheet.flatten(base) || {};
    const { transform, ...rest } = flat;
    return [
      rest,
      { transform: [...(transform || []), { scale }] },
    ];
  };

  return (
    <Pressable
      {...pressableProps}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={resolveStyle}
    >
      {children}
    </Pressable>
  );
}
