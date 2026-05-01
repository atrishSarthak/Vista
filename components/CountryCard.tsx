/**
 * CountryCard — Vista Brand Kit
 *
 * Unselected : white bg · #F0F0F0 border · soft shadow · black text
 * Selected   : #EFF6FF tint · #0099FF border (2px) · spring scale-up
 *              · blue checkmark badge top-right
 */

import React, { memo, useCallback, useEffect, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { Country } from '../types';

// ─── Vista brand tokens ────────────────────────────────────────────────────────
const C = {
  white:    '#FFFFFF',
  black:    '#000000',
  blue:     '#0099FF',
  silver:   '#A6A6A6',
  border:   '#F0F0F0',
  blueBg:   '#EFF6FF',
  blueTint: '#DBEAFE',
};

// ─── Visa type helper ──────────────────────────────────────────────────────────
function visaLabel(country: Country): string {
  const n = country.name.toLowerCase();
  if (n.includes('uae') || n.includes('emirates')) return 'UAE Visa';
  if (n === 'germany' || n === 'france' || n === 'italy') return 'Schengen';
  if (n === 'vietnam') return 'E-Visa';
  if (n === 'india') return 'Visa Application';
  if (n.includes('usa') || n.includes('united states')) return 'DS-160 Photo';
  if (n.includes('uk') || n.includes('britain')) return 'UK Visa';
  return country.region;
}

// ─── Props ─────────────────────────────────────────────────────────────────────
interface CountryCardProps {
  country: Country;
  selected?: boolean;
  onPress: (country: Country) => void;
}

// ─── Component ─────────────────────────────────────────────────────────────────
export const CountryCard = memo(function CountryCard({
  country,
  selected = false,
  onPress,
}: CountryCardProps) {
  const handlePress = useCallback(() => onPress(country), [country, onPress]);

  // Spring scale on select/deselect
  const scale = useRef(new Animated.Value(1)).current;

  // Interpolated border color (can't use native driver for color)
  const borderAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(scale, {
      toValue: selected ? 1.04 : 1,
      tension: 90,
      friction: 7,
      useNativeDriver: true,
    }).start();

    Animated.timing(borderAnim, {
      toValue: selected ? 1 : 0,
      duration: 180,
      useNativeDriver: false,
    }).start();
  }, [selected, scale, borderAnim]);

  const animatedBackgroundColor = borderAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [C.white, C.blue],
  });

  const label = visaLabel(country);
  const dimStr = `${country.dimensions.widthMM}×${country.dimensions.heightMM}mm`;

  const nameColor = selected ? C.white : '#0A0A0A';
  const dimColor = selected ? 'rgba(255,255,255,0.8)' : C.silver;
  const tagBg = selected ? 'rgba(255,255,255,0.2)' : '#F2F2F2';
  const tagColor = selected ? C.white : '#555555';

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`Select ${country.name}`}
      accessibilityState={{ selected }}
      style={styles.pressable}
    >
      <Animated.View style={[styles.scaleWrap, { transform: [{ scale }] }]}>
        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: animatedBackgroundColor,
              borderColor: selected ? 'transparent' : C.border,
              borderWidth: 1.5,
            },
            selected && styles.cardSelectedShadow,
          ]}
        >
          {/* Checkmark badge */}
          {selected && (
            <View style={styles.checkBadge}>
              <Text style={styles.checkIcon}>✓</Text>
            </View>
          )}

          {/* Flag */}
          <Text style={styles.flag}>{country.flag}</Text>

          {/* Country name */}
          <Text style={[styles.name, { color: nameColor }]} numberOfLines={2}>
            {country.name}
          </Text>

          {/* Visa type pill */}
          <View style={[styles.visaTag, { backgroundColor: tagBg }]}>
            <Text style={[styles.visaTagText, { color: tagColor }]}>
              {label}
            </Text>
          </View>

          {/* Dimensions */}
          <Text style={[styles.dim, { color: dimColor }]}>{dimStr}</Text>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
});

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  pressable: {
    flex: 1,
  },
  scaleWrap: {
    flex: 1,
  },
  card: {
    flex: 1,
    borderRadius: 20,
    padding: 16,
    gap: 5,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.07,
        shadowRadius: 10,
      },
      android: { elevation: 3 },
    }),
  },
  cardSelectedShadow: {
    ...Platform.select({
      ios: {
        shadowOpacity: 0.14,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 6 },
        shadowColor: '#0099FF',
      },
      android: { elevation: 8 },
    }),
  },
  checkBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  checkIcon: {
    color: C.white,
    fontSize: 11,
    fontWeight: '800',
  },
  flag: {
    fontSize: 44,
    marginBottom: 2,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0A0A0A',
    lineHeight: 21,
    letterSpacing: -0.3,
  },
  visaTag: {
    alignSelf: 'flex-start',
    backgroundColor: '#F2F2F2',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 2,
  },
  visaTagActive: {
    backgroundColor: C.blueTint,
  },
  visaTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#555555',
    letterSpacing: 0.1,
  },
  visaTagTextActive: {
    color: C.blue,
  },
  dim: {
    fontSize: 11,
    color: C.silver,
    fontWeight: '400',
    marginTop: 1,
  },
});
