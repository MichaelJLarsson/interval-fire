import React, { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'

import { Colors } from '@/constants/theme'

interface ConfettiProps {
  count?: number
  speed?: number // 1.0 is default, higher is faster
  duration?: number // total duration in ms
}

const CONFETTI_COLORS = [
  Colors.work,
  Colors.rest,
  Colors.prep,
  Colors.strength,
  '#FFD700', // Gold
  '#FF69B4', // HotPink
  '#00BFFF', // DeepSkyBlue
  '#FFA500', // Orange
  '#32CD32', // LimeGreen
]

const ConfettiPiece = ({
  index,
  speed,
  baseDuration,
}: {
  index: number
  speed: number
  baseDuration: number
}) => {
  const progress = useSharedValue(0)

  // Rolled once per piece so re-renders don't reshuffle its trajectory.
  const [randomTraits] = useState(() => ({
    angle: Math.random() * Math.PI * 2,
    distanceFactor: 40 + Math.random() * 140,
    rotation: Math.random() * 360,
    size: 6 + Math.random() * 6,
    durationFactor: 0.8 + Math.random() * 0.4,
    delay: Math.random() * 200,
  }))
  const { angle, rotation, size, delay } = randomTraits
  // Speed scales the distance directly, independent of duration
  const distance = randomTraits.distanceFactor * speed
  const color = CONFETTI_COLORS[index % CONFETTI_COLORS.length]
  // Duration strictly scales the animation time
  const duration = baseDuration * randomTraits.durationFactor

  useEffect(() => {
    progress.set(
      withDelay(
        delay,
        withTiming(1, {
          duration,
          easing: Easing.out(Easing.quad),
        }),
      ),
    )
  }, [delay, duration, progress])

  const animatedStyle = useAnimatedStyle(() => {
    const x = Math.cos(angle) * distance * progress.value
    const y = Math.sin(angle) * distance * progress.value

    // Gravity effect: as progress increases, the pieces fall down more
    // We scale gravity with distance/speed to keep it looking natural
    const gravity = progress.value * progress.value * (60 * (speed * 0.5 + 0.5))

    return {
      transform: [
        { translateX: x },
        { translateY: y + gravity },
        { rotate: `${rotation + progress.value * 720}deg` },
        { scale: interpolate(progress.value, [0, 0.1, 0.9, 1], [0, 1, 1, 0]) },
      ],
      opacity: interpolate(progress.value, [0, 0.8, 1], [1, 1, 0]),
      backgroundColor: color,
      width: size,
      height: size,
      borderRadius: index % 3 === 0 ? size / 2 : 2, // Mix of circles and squares
      marginLeft: -size / 2, // Center the piece
      marginTop: -size / 2,
    }
  })

  return <Animated.View style={[styles.piece, animatedStyle]} />
}

export const ConfettiExplosion = ({ count = 40, speed = 1, duration = 1000 }: ConfettiProps) => {
  return (
    <View style={styles.container} pointerEvents="none">
      <View style={styles.emitter}>
        {[...Array(count)].map((_, i) => (
          <ConfettiPiece key={i} index={i} speed={speed} baseDuration={duration} />
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    zIndex: 10,
  },
  emitter: {
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  piece: {
    position: 'absolute',
  },
})
