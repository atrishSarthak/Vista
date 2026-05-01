import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Circle, Svg } from 'react-native-svg';

import { scoreColor } from '../lib/helpers';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface ConfidenceScoreProps {
  score: number; // 0–100
  size?: number;
}

const RADIUS = 44;
const STROKE_WIDTH = 8;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ConfidenceScore({ score, size = 120 }: ConfidenceScoreProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(score / 100, { duration: 900 });
  }, [score, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRCUMFERENCE * (1 - progress.value),
  }));

  const color = scoreColor(score);
  const label = score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : 'Needs work';

  return (
    <View style={styles.wrapper}>
      <Svg width={size} height={size} viewBox="0 0 110 110">
        {/* Track */}
        <Circle
          cx={55}
          cy={55}
          r={RADIUS}
          stroke="#1E293B"
          strokeWidth={STROKE_WIDTH}
          fill="none"
        />
        {/* Progress arc */}
        <AnimatedCircle
          cx={55}
          cy={55}
          r={RADIUS}
          stroke={color}
          strokeWidth={STROKE_WIDTH}
          fill="none"
          strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          animatedProps={animatedProps}
          strokeLinecap="round"
          rotation={-90}
          originX={55}
          originY={55}
        />
      </Svg>

      {/* Center text */}
      <View style={[styles.center, { width: size, height: size }]}>
        <Text style={[styles.scoreNumber, { color }]}>{score}</Text>
        <Text style={styles.scoreUnit}>/ 100</Text>
        <Text style={[styles.label, { color }]}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNumber: {
    fontSize: 28,
    fontWeight: '800',
    lineHeight: 32,
  },
  scoreUnit: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
