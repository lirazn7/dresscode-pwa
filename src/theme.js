// Tokens do redesign "Arquivo de ateliê" — identidade roxa.
// Uso: const theme = useTheme() (de './themeContext') e makeStyles(theme).
// NÃO importe este arquivo diretamente nas telas: os estilos são criados
// uma vez no carregamento do módulo, e o tema precisa trocar em tempo real.
// Não há nenhuma lógica de back-end aqui: só cores, raios e espaçamentos.
//
// Paletas semânticas: lightColors e darkColors têm as MESMAS chaves, então
// o modo claro fica pixel-idêntico ao anterior e o escuro só troca valores.
// Regras seguidas (ui-ux-pro-max / frontend-design):
// - nenhum cinza do claro foi reaproveitado no escuro;
// - contraste de texto conferido em cada tema (ver
//   ~/workspace/dresscode-pwa-fix/contraste-modo-escuro.py):
//   texto normal >= 4.5:1 nas superfícies escuras;
// - accentText existe porque #6C4FE0 como TEXTO no escuro fica ~2.9:1:
//   para texto/ícone usa-se accentText (#B79CFF, 7.5:1); accent (#6C4FE0)
//   fica só para preenchimentos (botões, bordas) com texto branco (5.5:1);
// - danger (texto/ícone) e dangerBg (botão com texto branco) são tokens
//   separados: #B3261E como fundo com texto branco passa (6.5:1), mas
//   como texto no escuro falha — no escuro o texto usa #FF8A80 (7.5:1);
// - muted no CLARO já estava abaixo de 4.5:1 (2.4:1, pré-existente, P1 da
//   revisão de UI) e não foi alterado para não mudar o visual claro; no
//   escuro usa #9C93B8 (5.9:1). muted só é usado hoje num ícone decorativo.
export const lightColors = {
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
  purpleText: '#2E1B69', // roxo como TEXTO/ÍCONE (igual ao purple no claro)
  accent: '#6C4FE0', // violeta — acento (preenchimentos)
  accentText: '#6C4FE0', // violeta — texto/ícone (igual ao accent no claro)
  accentSoft: '#DDB7FF', // lilás — destaques
  lilac: '#DDB7FF',
  violetLight: '#BA7EF4',
  // Logo: roxo sobre fundo claro
  logo: '#2E1B69',
  // Ícone de estado vazio (Vitrine)
  emptyIcon: '#443a52',
  // Linhas / estados
  line: '#E9E4DE',
  lineDark: 'rgba(221, 183, 255, 0.14)',
  danger: '#B3261E',
  dangerBg: '#B3261E', // botão destrutivo com texto branco
  dangerSoft: '#FF6B81',
  white: '#FFFFFF',
};

// Modo escuro: ameixa profundo, nunca preto puro — a identidade roxa continua.
// Superfícies: bg #120A1E, cards #221538, papel #17102A, feed #1B1132.
export const darkColors = {
  bg: '#120A1E',
  surface: '#221538',
  surface2: '#2A1B45',
  lilacBg: '#1B1132',
  card: '#221538',
  paper: '#17102A',
  onPurpleMuted: '#CFC6FF',
  onPurpleBio: '#EDE9FF',
  ink: '#F5F1FA',
  text: '#E5E2E1',
  muted: '#9C93B8',
  secondary: '#B7AEC9',
  purple: '#2E1B69',
  purpleText: '#B79CFF', // roxo como TEXTO/ÍCONE no escuro (7.5:1 sobre card)
  accent: '#6C4FE0',
  accentText: '#B79CFF',
  accentSoft: '#DDB7FF',
  lilac: '#DDB7FF',
  violetLight: '#BA7EF4',
  // Logo: branca sobre fundo escuro
  logo: '#FFFFFF',
  emptyIcon: '#B7AEC9',
  line: 'rgba(221, 183, 255, 0.16)',
  lineDark: 'rgba(221, 183, 255, 0.24)',
  danger: '#FF8A80',
  dangerBg: '#B3261E',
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
