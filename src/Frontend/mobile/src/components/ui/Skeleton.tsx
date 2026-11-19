import React, { useEffect, useRef } from 'react'
import { Animated, DimensionValue, StyleSheet, View, ViewStyle } from 'react-native'
import { radius, spacing, useThemeColors, type AppColors } from '../../theme/tokens'

export interface SkeletonProps {
  width?: DimensionValue
  height?: number
  borderRadius?: number
  style?: ViewStyle
}

export function Skeleton({
  width = '100%',
  height = 20,
  borderRadius = radius.md,
  style
}: SkeletonProps) {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const opacity = useRef(new Animated.Value(0.45)).current

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 750,
          useNativeDriver: true
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true
        })
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [opacity])

  return (
    <Animated.View
      style={[
        styles.skeleton,
        { width, height, borderRadius, opacity },
        style
      ]}
    />
  )
}

export function CardSkeletonList({ count = 3 }: { count?: number }) {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  return (
    <View style={styles.list}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.card}>
          <View style={styles.row}>
            <Skeleton width={44} height={44} borderRadius={radius.md} />
            <View style={styles.col}>
              <Skeleton width="70%" height={18} />
              <Skeleton width="45%" height={14} />
            </View>
          </View>
          <Skeleton width="100%" height={48} borderRadius={radius.lg} />
        </View>
      ))}
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  skeleton: {
    backgroundColor: colors.surface.border
  },
  list: {
    gap: spacing.md
  },
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: spacing.md
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md
  },
  col: {
    flex: 1,
    gap: spacing.sm
  }
})
}
