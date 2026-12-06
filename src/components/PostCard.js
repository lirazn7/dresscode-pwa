import React, { useMemo } from 'react';
import { TouchableOpacity, Image, Text, View, StyleSheet, Dimensions } from 'react-native';
import { useTheme } from '../themeContext';

const APP_WIDTH = Math.min(Dimensions.get('window').width, 480);
const COLUMN_WIDTH = (APP_WIDTH - 45) / 2;

// PostCard alinhado aos tokens: sem LinearGradient, sem overlay escuro
// com gradiente, sem fundo #4A1461. Cartão branco/lilás claro, raio 16,
// overlay simples com @username e contagem "amei" textual.
// Props mantidas: post, onPress, showStats, customStyle.
export default function PostCard({ post, onPress, showStats = true, customStyle }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <TouchableOpacity onPress={onPress} style={[styles.postCard, customStyle]}>
      <Image source={{ uri: post.imageuri }} style={styles.postImage} />

      {showStats && (
        <View style={styles.postOverlay}>
          <Text style={styles.postUsername}>@{post.username || 'usuario'}</Text>
          <View style={styles.miniStatsRow}>
            <Text style={styles.miniStatText}>
              {post.totalLikes || 0} {post.totalLikes === 1 ? 'amei' : 'amaram'}
            </Text>
            <Text style={styles.miniStatText}>
              {post.totalComments || 0} comentários
            </Text>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
  postCard: {
    width: COLUMN_WIDTH,
    height: 280,
    borderRadius: theme.radius.md,
    overflow: 'hidden',
    backgroundColor: theme.colors.lilacBg,
  },
  postImage: {
    width: '100%',
    height: '100%',
  },
  postOverlay: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    padding: 12,
    backgroundColor: 'rgba(46, 27, 105, 0.82)',
  },
  postUsername: {
    color: theme.colors.white,
    fontWeight: 'bold',
    fontSize: 12,
  },
  miniStatsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 2,
  },
  miniStatText: {
    color: theme.colors.accentSoft,
    fontSize: 12,
  },
  });
}
