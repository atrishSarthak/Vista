/**
 * Vista — Home / Country Selection Screen
 *
 * Design system: Vista_Brand_Kit.md
 *  - Background  : #FFFFFF
 *  - Text        : #000000 / #A6A6A6 (muted)
 *  - Accent      : #0099FF (Framer Blue)
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from 'convex/react';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Image,
  ListRenderItemInfo,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../convex/_generated/api';
import { CountryCard } from '../../components/CountryCard';
import { useVisaSnapStore } from '../../store/visaSnapStore';
import type { Country } from '../../types';

// ─── Vista brand tokens ────────────────────────────────────────────────────────
const C = {
  white:    '#FFFFFF',
  black:    '#000000',
  blue:     '#0099FF',
  silver:   '#A6A6A6',
  border:   '#F0F0F0',
  bg:       '#FAFAFA',
  disabled: '#EBEBEB',
  disabledText: '#BBBBBB',
};

// ─── Skeleton card ─────────────────────────────────────────────────────────────
function SkeletonCard() {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 800, useNativeDriver: true }),
      ]),
    ).start();
  }, [shimmer]);

  const opacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.9] });

  return (
    <Animated.View style={[sk.card, { opacity }]}>
      <View style={sk.flag} />
      <View style={sk.line} />
      <View style={[sk.line, { width: '55%' }]} />
      <View style={sk.tag} />
    </Animated.View>
  );
}
const sk = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 20,
    backgroundColor: '#F5F5F5',
    padding: 16,
    gap: 8,
    minHeight: 160,
  },
  flag: { width: 44, height: 44, borderRadius: 8, backgroundColor: '#E8E8E8' },
  line: { height: 13, borderRadius: 6, backgroundColor: '#E0E0E0', width: '80%' },
  tag:  { height: 22, borderRadius: 6, backgroundColor: '#EBEBEB', width: '50%', marginTop: 4 },
});

// ─── Search bar ────────────────────────────────────────────────────────────────
interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
}
function SearchBar({ value, onChange }: SearchBarProps) {
  return (
    <View style={sb.wrapper}>
      <Text style={sb.icon}>⌕</Text>
      <TextInput
        style={sb.input}
        placeholder="Search countries…"
        placeholderTextColor={C.silver}
        value={value}
        onChangeText={onChange}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChange('')} hitSlop={8}>
          <Text style={sb.clear}>✕</Text>
        </Pressable>
      )}
    </View>
  );
}
const sb = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    height: 46,
    gap: 8,
  },
  icon: { fontSize: 18, color: C.silver },
  input: {
    flex: 1,
    fontSize: 15,
    color: C.black,
    fontWeight: '400',
    height: '100%',
    fontFamily: 'Inter-Regular',
  },
  clear: { fontSize: 13, color: C.silver, fontWeight: '600', fontFamily: 'Inter-SemiBold' },
});

// ─── Screen ────────────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const countries  = useQuery(api.countries.list);
  const selectedCountry = useVisaSnapStore((s) => s.selectedCountry);
  const setCountry = useVisaSnapStore((s) => s.setCountry);

  const [search,        setSearch]        = useState('');
  const [activeCountry, setActiveCountry] = useState<Country | null>(null);
  const [fetchError,    setFetchError]    = useState(false);

  const proceedAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (selectedCountry && !activeCountry) {
      Animated.timing(proceedAnim, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(proceedAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }
  }, [selectedCountry, activeCountry, proceedAnim]);

  // Convex timeout
  useEffect(() => {
    const t = setTimeout(() => {
      if (countries === undefined) setFetchError(true);
    }, 10_000);
    return () => clearTimeout(t);
  }, [countries]);

  const filtered = countries
    ? countries.filter((c: Country) =>
        c.name.toLowerCase().includes(search.toLowerCase()),
      )
    : [];

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleCardPress = useCallback(
    (country: Country) => {
      if (selectedCountry?.id === country.id) {
        // Deselect if already selected
        setCountry(null);
        setActiveCountry(null);
      } else {
        // Select and show modal
        setCountry(country);
        setActiveCountry(country);
      }
    },
    [selectedCountry, setCountry],
  );

  const handleProceed = useCallback(() => {
    setActiveCountry(null); // Just close the modal, country is already saved globally
    router.push('/camera');
  }, []);

  // ── Render item ────────────────────────────────────────────────────────────
  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Country>) => (
      <CountryCard
        country={item}
        selected={selectedCountry?.id === item.id}
        onPress={handleCardPress}
      />
    ),
    [handleCardPress, selectedCountry],
  );

  const renderEmpty = useCallback(
    () => (
      <View style={styles.emptyState}>
        <Text style={styles.emptyIcon}>🌍</Text>
        <Text style={styles.emptyTitle}>No countries found</Text>
        <Text style={styles.emptySubtitle}>Try a different search term</Text>
      </View>
    ),
    [],
  );

  // ── Loading ────────────────────────────────────────────────────────────────
  if (countries === undefined && !fetchError) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <View style={[styles.fixedHeaderContainer, { paddingTop: insets.top }]}>
          <View style={styles.floatingHeader}>
            <View style={styles.logoRow}>
              <View style={styles.logoDot} />
              <Text style={styles.logoText}>Vista</Text>
            </View>
            <Text style={styles.headline}>Choose your{'\n'}destination</Text>
            <Text style={styles.subtitle}>
              We'll prepare the right photo standards automatically.
            </Text>
          </View>
        </View>
        <View style={[styles.skeletonGrid, { backgroundColor: C.white }]}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.skeletonRow}>
              <SkeletonCard />
              <SkeletonCard />
            </View>
          ))}
        </View>
      </View>
    );
  }

  // ── Error ──────────────────────────────────────────────────────────────────
  if (fetchError) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <View style={[styles.fixedHeaderContainer, { paddingTop: insets.top }]}>
          <View style={styles.floatingHeader}>
            <View style={styles.logoRow}>
              <View style={styles.logoDot} />
              <Text style={styles.logoText}>Vista</Text>
            </View>
            <Text style={styles.headline}>Choose your{'\n'}destination</Text>
            <Text style={styles.subtitle}>
              We'll prepare the right photo standards automatically.
            </Text>
          </View>
        </View>
        <View style={[styles.errorState, { backgroundColor: C.white }]}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={styles.errorTitle}>Connection failed</Text>
          <Text style={styles.errorSubtitle}>
            Could not reach the database.{'\n'}Check your network and try again.
          </Text>
          <Pressable onPress={() => setFetchError(false)} style={styles.retryBtn}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ── Main ───────────────────────────────────────────────────────────────────
  const tabBarHeight = 72 + (insets.bottom > 0 ? insets.bottom : 16);
  const ctaBottom = tabBarHeight + 32;

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      
      {/* Fixed Floating Header */}
      <View style={[styles.fixedHeaderContainer, { paddingTop: insets.top }]}>
        <View style={styles.floatingHeader}>
          <Image 
            source={require('../../assets/vistaLogo.png')} 
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.headline}>Choose your{'\n'}destination</Text>
          <Text style={styles.subtitle}>
            We'll prepare the right photo standards automatically.
          </Text>
        </View>
      </View>

      <FlatList
        data={filtered}
        style={{ zIndex: 1 }}
        renderItem={renderItem}
        keyExtractor={(c: Country) => c.id}
        numColumns={2}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        columnWrapperStyle={styles.columnWrapper}
        ListHeaderComponent={
          <View style={styles.searchWrapper}>
            <SearchBar value={search} onChange={setSearch} />
          </View>
        }
        ListEmptyComponent={renderEmpty}
      />

      {/* ── FLOATING PROCEED CTA ──────────────────────────────────────────────── */}
      <Animated.View
        style={[
          styles.floatingProceedContainer,
          {
            bottom: ctaBottom,
            zIndex: 4,
            opacity: proceedAnim,
            transform: [
              {
                translateY: proceedAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [10, 0], // Subtle slide up
                }),
              },
              {
                scale: proceedAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.96, 1], // Subtle scale-in
                }),
              },
            ],
          },
        ]}
        pointerEvents={selectedCountry && !activeCountry ? 'auto' : 'none'}
      >
        <Pressable onPress={() => router.push('/camera')}>
          {({ pressed }) => (
            <View style={[styles.floatingProceedBtn, pressed && { transform: [{ scale: 0.98 }] }]}>
              <Text style={styles.floatingProceedText}>Proceed →</Text>
            </View>
          )}
        </Pressable>
      </Animated.View>

      {/* ── BOTTOM SHEET MODAL ──────────────────────────────────────────────── */}
      <Modal visible={!!activeCountry} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalDismiss} onPress={() => setActiveCountry(null)} />
          <View style={[styles.bottomSheet, { paddingBottom: Math.max(insets.bottom, 24) }]}>
            
            {/* Header */}
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetFlag}>{activeCountry?.flag}</Text>
              <Text style={styles.sheetTitle} numberOfLines={1}>{activeCountry?.name}</Text>
            </View>

            {/* Info Section */}
            <View style={styles.sheetInfo}>
              <Text style={styles.sheetInfoTitle}>Requirements</Text>
              
              <View style={styles.bulletRow}>
                <Text style={styles.bulletDot}>•</Text>
                <Text style={styles.bulletText}>Photo Size: {activeCountry?.dimensions.widthMM}mm x {activeCountry?.dimensions.heightMM}mm</Text>
              </View>
              <View style={styles.bulletRow}>
                <Text style={styles.bulletDot}>•</Text>
                <Text style={styles.bulletText}>Background: White</Text>
              </View>
              <View style={styles.bulletRow}>
                <Text style={styles.bulletDot}>•</Text>
                <Text style={styles.bulletText}>Head Position: Centered</Text>
              </View>
              <View style={styles.bulletRow}>
                <Text style={styles.bulletDot}>•</Text>
                <Text style={styles.bulletText}>Expression: Neutral</Text>
              </View>
            </View>

            {/* Footer Buttons */}
            <View style={styles.sheetFooter}>
              <Pressable onPress={() => setActiveCountry(null)} style={{ flex: 1 }}>
                {({ pressed }) => (
                  <View style={[styles.sheetBtnClose, pressed && { opacity: 0.8 }]}>
                    <Text style={styles.sheetBtnCloseText}>Close</Text>
                  </View>
                )}
              </Pressable>
              
              <Pressable onPress={handleProceed} style={{ flex: 1 }}>
                {({ pressed }) => (
                  <View style={[styles.sheetBtnProceed, pressed && { opacity: 0.8 }]}>
                    <Text style={styles.sheetBtnProceedText}>Proceed →</Text>
                  </View>
                )}
              </Pressable>
            </View>

          </View>
        </View>
      </Modal>

    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.black, // Black background for notch area
  },

  // ── Fixed Header Container ─────────────────────────────────────────────
  fixedHeaderContainer: {
    backgroundColor: C.black,
    paddingTop: 0,
  },
  floatingHeader: {
    backgroundColor: C.black,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 20,
  },
  logo: {
    height: 24,
    width: 80,
    marginBottom: 16,
  },
  headline: {
    fontSize: 34,
    fontWeight: '700',
    color: C.white,
    lineHeight: 40,
    letterSpacing: -1,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: '#A6A6A6',
    lineHeight: 21,
    fontWeight: '400',
    marginTop: 2,
    fontFamily: 'Inter-Regular',
  },

  // ── Search ──────────────────────────────────────────────────────────────
  searchWrapper: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    backgroundColor: C.white,
  },

  // ── List ────────────────────────────────────────────────────────────────
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 140, // Increased to prevent overlap with floating CTA
    backgroundColor: C.white,
  },
  columnWrapper: {
    gap: 12,
    marginBottom: 12,
  },

  // ── Empty ────────────────────────────────────────────────────────────────
  emptyState: {
    alignItems: 'center',
    paddingTop: 60,
    gap: 10,
  },
  emptyIcon:     { fontSize: 48 },
  emptyTitle:    { fontSize: 18, fontWeight: '700', color: C.black, fontFamily: 'Inter-Bold' },
  emptySubtitle: { fontSize: 14, color: C.silver, fontFamily: 'Inter-Regular' },

  // ── Error ────────────────────────────────────────────────────────────────
  errorState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    gap: 12,
  },
  errorIcon:     { fontSize: 48 },
  errorTitle:    { fontSize: 20, fontWeight: '700', color: C.black, fontFamily: 'Inter-Bold' },
  errorSubtitle: { fontSize: 14, color: C.silver, textAlign: 'center', lineHeight: 22, fontFamily: 'Inter-Regular' },
  retryBtn: {
    marginTop: 8,
    backgroundColor: C.black,
    borderRadius: 14,
    paddingHorizontal: 32,
    paddingVertical: 14,
  },
  retryText: { color: C.white, fontWeight: '700', fontSize: 15, fontFamily: 'Inter-Bold' },

  // ── Skeleton ────────────────────────────────────────────────────────────
  skeletonGrid: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 12,
  },
  skeletonRow: { flexDirection: 'row', gap: 12 },

  // ── Bottom Sheet Modal ──────────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalDismiss: {
    flex: 1,
  },
  bottomSheet: {
    backgroundColor: C.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 20,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    gap: 16,
  },
  sheetFlag: {
    fontSize: 48,
  },
  sheetTitle: {
    flex: 1,
    fontSize: 26,
    fontWeight: '700',
    color: C.black,
    letterSpacing: -0.5,
  },
  sheetInfo: {
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 20,
    marginBottom: 32,
  },
  sheetInfoTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: C.silver,
    textTransform: 'uppercase',
    letterSpacing: 1.1,
    marginBottom: 16,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
    gap: 12,
  },
  bulletDot: {
    fontSize: 16,
    color: C.blue,
    lineHeight: 20,
  },
  bulletText: {
    fontSize: 15,
    color: '#333333',
    lineHeight: 20,
  },
  sheetFooter: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  sheetBtnClose: {
    backgroundColor: C.black,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBtnCloseText: {
    color: C.white,
    fontSize: 16,
    fontWeight: '700',
  },
  sheetBtnProceed: {
    backgroundColor: C.blue,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBtnProceedText: {
    color: C.white,
    fontSize: 16,
    fontWeight: '700',
  },

  // ── Floating Proceed CTA ────────────────────────────────────────────────
  floatingProceedContainer: {
    position: 'absolute',
    right: 16,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  floatingProceedBtn: {
    backgroundColor: C.blue,
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 10,
  },
  floatingProceedText: {
    color: C.white,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
