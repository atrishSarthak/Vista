import React, { useRef, useState } from 'react';
import {
  Image,
  PanResponder,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { clamp } from '../lib/helpers';

interface BeforeAfterComparisonProps {
  beforeUri: string;
  afterUri: string;
}

export function BeforeAfterComparison({ beforeUri, afterUri }: BeforeAfterComparisonProps) {
  const { width: screenWidth } = useWindowDimensions();
  const containerWidth = screenWidth - 32; // 16px horizontal padding each side
  const imageHeight = containerWidth * 1.2;

  const [dividerX, setDividerX] = useState(containerWidth / 2);
  const dividerRef = useRef(containerWidth / 2);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_, { dx }) => {
        const next = clamp(dividerRef.current + dx, 0, containerWidth);
        setDividerX(next);
      },
      onPanResponderRelease: (_, { dx }) => {
        dividerRef.current = clamp(dividerRef.current + dx, 0, containerWidth);
      },
    }),
  ).current;

  return (
    <View style={[styles.container, { width: containerWidth, height: imageHeight }]}>
      {/* After image (full, behind) */}
      <Image
        source={{ uri: afterUri }}
        style={[styles.image, { width: containerWidth, height: imageHeight }]}
        resizeMode="cover"
      />

      {/* Before image clipped to left of divider */}
      <View style={[styles.beforeClip, { width: dividerX }]}>
        <Image
          source={{ uri: beforeUri }}
          style={[styles.image, { width: containerWidth, height: imageHeight }]}
          resizeMode="cover"
        />
      </View>

      {/* Labels */}
      <View style={[styles.labelLeft, { left: Math.min(dividerX - 60, 8) }]}>
        <Text style={styles.labelText}>BEFORE</Text>
      </View>
      <View style={[styles.labelRight, { left: Math.max(dividerX + 8, containerWidth - 70) }]}>
        <Text style={styles.labelText}>AFTER</Text>
      </View>

      {/* Draggable divider */}
      <View
        style={[styles.divider, { left: dividerX - 1 }]}
        {...panResponder.panHandlers}
      >
        <View style={styles.handle}>
          <Text style={styles.handleArrows}>‹ ›</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    overflow: 'hidden',
    alignSelf: 'center',
  },
  image: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  beforeClip: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  divider: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  handleArrows: {
    fontSize: 16,
    color: '#0F172A',
    fontWeight: '700',
    letterSpacing: -2,
  },
  labelLeft: {
    position: 'absolute',
    top: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  labelRight: {
    position: 'absolute',
    top: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  labelText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
});
