// Tokens do redesign "Arquivo de ateliê" — identidade roxa.
// Uso: import theme from '../theme' (ou './theme' a partir de src/).
// Não há nenhuma lógica de back-end aqui: só cores, raios e espaçamentos.
export const colors = {
  // Fundos escuros (appbar, telas escuras)
  bg: '#0A050F',
  surface: '#160D22',
  surface2: '#1E1233',
  // Fundo claro da Vitrine (mockup aprovado)
  lilacBg: '#F1ECFF',
  card: '#FFFFFF',
  // Papel do Perfil (mockup aprovado) — o lilás fica só na Vitrine
  paper: '#FAF9F7',
  // Texto sobre roxo (herói do Perfil)
  onPurpleMuted: '#CFC6FF',
  onPurpleBio: '#EDE9FF',
  // Texto
  ink: '#1C1917',
  text: '#E5E2E1',
  muted: '#A8A29A',
  secondary: '#6E6A66',
  // Identidade roxa
  purple: '#2E1B69', // roxo profundo — cor principal
  accent: '#6C4FE0', // violeta — acento
  accentSoft: '#DDB7FF', // lilás — destaques
  lilac: '#DDB7FF',
  violetLight: '#BA7EF4',
  // Linhas / estados
  line: '#E9E4DE',
  lineDark: 'rgba(221, 183, 255, 0.14)',
  danger: '#B3261E',
  dangerSoft: '#FF6B81',
  white: '#FFFFFF',
};

export const spacing = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
};

export const radius = {
  sm: 8,
  md: 16,
  pill: 999,
};

export const typography = {
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
  sizes: { xs: 12, sm: 14, md: 16, lg: 20 },
};

// Sem sombras pesadas e sem gradientes no novo visual:
// elevação máxima é um traço de 1px (line/lineDark), nunca sombra difusa.
export const shadows = {
  none: { shadowOpacity: 0, elevation: 0 },
};

const theme = { colors, spacing, radius, typography, shadows };
export default theme;
