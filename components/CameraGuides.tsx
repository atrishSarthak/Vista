/**
 * CameraGuides — two visual aids rendered over the live camera preview:
 *
 *  1. GridOverlay  — rule-of-thirds grid (4 lines, very subtle, like Apple Camera)
 *  2. TiltMeter    — a horizon-level indicator driven by the device accelerometer
 *                    (same technology iPhone camera level uses). Updates at 20 Hz
 *                    so it feels perfectly smooth. Shows angle text only when
 *                    meaningfully tilted (|roll| > 1°).
 *
 * Neither component makes network calls or depends on live validation — they
 * work entirely from the device sensors and draw nothing that could distract
 * the user when the shot looks good.
 */

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Accelerometer } from 'expo-sensors';

// ─── 1. Grid overlay ──────────────────────────────────────────────────────────

export function GridOverlay() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Horizontal lines at 1/3 and 2/3 */}
      <View style={[g.line, g.h, { top: '33.33%' }]} />
      <View style={[g.line, g.h, { top: '66.66%' }]} />
      {/* Vertical lines at 1/3 and 2/3 */}
      <View style={[g.line, g.v, { left: '33.33%' }]} />
      <View style={[g.line, g.v, { left: '66.66%' }]} />
    </View>
  );
}

const g = StyleSheet.create({
  line: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  h: { left: 0, right: 0, height: StyleSheet.hairlineWidth },
  v: { top: 0, bottom: 0, width: StyleSheet.hairlineWidth },
});

// ─── 2. Tilt meter ────────────────────────────────────────────────────────────

const MAX_TRAVEL_PX = 48;   // px the indicator can slide left/right at ±10°
const LEVEL_THRESHOLD = 1.2; // degrees — within this = considered level

export function TiltMeter() {
  const { width } = useWindowDimensions();

  // Animated value stores the raw roll angle in degrees
  const rollAnim = useRef(new Animated.Value(0)).current;
  // Separate animated value for opacity so the label fades in/out
  const labelOpacity = useRef(new Animated.Value(0)).current;

  // Rolling average to smooth out accelerometer jitter
  const history = useRef<number[]>([]);

  useEffect(() => {
    Accelerometer.setUpdateInterval(50); // 20 Hz

    const sub = Accelerometer.addListener(({ x, y }) => {
      // atan2(x, -y) gives the phone's roll angle in the plane of the screen.
      // When perfectly upright: x≈0, y≈-1  →  atan2(0, 1) = 0°
      // Tilted clockwise 10°:   x≈0.17, y≈-0.98 → atan2(0.17, 0.98) ≈ 10°
      const raw = Math.atan2(x, -y) * (180 / Math.PI);

      // Keep a 5-sample rolling average
      history.current.push(raw);
      if (history.current.length > 5) history.current.shift();
      const avg =
        history.current.reduce((a, b) => a + b, 0) / history.current.length;

      Animated.spring(rollAnim, {
        toValue: avg,
        tension: 60,
        friction: 10,
        useNativeDriver: true,
      }).start();

      Animated.timing(labelOpacity, {
        toValue: Math.abs(avg) > LEVEL_THRESHOLD ? 1 : 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    });

    return () => sub.remove();
  }, [rollAnim, labelOpacity]);

  // Map roll degrees → horizontal pixel offset
  const translateX = rollAnim.interpolate({
    inputRange: [-10, 10],
    outputRange: [-MAX_TRAVEL_PX, MAX_TRAVEL_PX],
    extrapolate: 'clamp',
  });

  // Color: white when level, gold when slightly off, red when too tilted
  const indicatorColor = rollAnim.interpolate({
    inputRange: [-8, -LEVEL_THRESHOLD, LEVEL_THRESHOLD, 8],
    outputRange: ['#EF4444', '#FBBF24', '#FBBF24', '#EF4444'],
    extrapolate: 'clamp',
  });

  // The label text can't be directly animated, so derive it in JS
  // We'll update it via a listener
  const rollRef = useRef(0);
  const [displayAngle, setDisplayAngle] = React.useState('0.0°');
  useEffect(() => {
    const id = rollAnim.addListener(({ value }) => {
      rollRef.current = value;
      setDisplayAngle(`${Math.abs(value).toFixed(1)}°`);
    });
    return () => rollAnim.removeListener(id);
  }, [rollAnim]);

  const barWidth = Math.min(width * 0.45, 200);

  return (
    <View style={[m.wrapper, { width: barWidth }]} pointerEvents="none">
      {/* Rail — the reference line */}
      <View style={m.rail} />

      {/* Center tick mark */}
      <View style={m.centerTick} />

      {/* Moving indicator */}
      <Animated.View
        style={[
          m.indicator,
          {
            transform: [{ translateX }],
            backgroundColor: indicatorColor as unknown as string,
          },
        ]}
      />

      {/* Angle label — fades in when tilted */}
      <Animated.View style={[m.labelRow, { opacity: labelOpacity }]}>
        <Animated.Text
          style={[m.label, { color: indicatorColor as unknown as string }]}
        >
          {displayAngle}
        </Animated.Text>
      </Animated.View>
    </View>
  );
}

const m = StyleSheet.create({
  wrapper: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    height: 32,
  },
  rail: {
    position: 'absolute',
    height: StyleSheet.hairlineWidth,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  centerTick: {
    position: 'absolute',
    width: 2,
    height: 10,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  indicator: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  labelRow: {
    position: 'absolute',
    bottom: -2,
    alignItems: 'center',
  },
  label: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
