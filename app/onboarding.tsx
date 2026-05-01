/**
 * Vista — Onboarding Flow (4 screens)
 *
 * Follows Vista_Brand_Kit.md exactly:
 *  - Background    : #FFFFFF (Pure White)
 *  - Primary text  : #000000 (Void Black)
 *  - Accent        : #0099FF (Framer Blue)
 *  - Secondary text: #A6A6A6 (Muted Silver)
 *  - Error/warning : #D45847 (Coral)
 *  - Cards         : white, #F0F0F0 border, 20 radius, soft shadow
 *  - Primary button: black bg, white text, 16 radius, 52 height
 *  - Secondary btn : white bg, #0099FF border + text
 *
 * Screen 1 — Splash       (tap anywhere to continue)
 * Screen 2 — Step 1       Country selection concept  ● ○ ○
 * Screen 3 — Step 2       Capture + live guidance    ○ ● ○
 * Screen 4 — Step 3       AI final result            ○ ○ ●
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import LottieView from 'lottie-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  FlatList,
  Image,
  ListRenderItemInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';

const { width: W } = Dimensions.get('window');

// Shared animation size — use this constant across ALL onboarding screens
// (country, camera, result) to ensure visual consistency.
const ANIMATION_SIZE = Math.min(W * 0.72, 280);

// ─── Brand tokens ──────────────────────────────────────────────────────────────
const C = {
  white:    '#FFFFFF',
  black:    '#000000',
  blue:     '#0099FF',
  silver:   '#A6A6A6',
  coral:    '#D45847',
  border:   '#F0F0F0',
  inactive: '#E8E8E8',
  bg:       '#FAFAFA',
  green:    '#16A34A',
  greenBg:  '#DCFCE7',
  coralBg:  '#FEE2E2',
  blueBg:   '#EFF6FF',
  textMid:  '#3D3D3D',
};

// ─── Slide IDs ─────────────────────────────────────────────────────────────────
type SlideId = 'splash' | 'country' | 'capture' | 'result';
const SLIDE_IDS: SlideId[] = ['splash', 'country', 'capture', 'result'];

// ─── Progress dots ─────────────────────────────────────────────────────────────
function ProgressDots({ current }: { current: number }) {
  const widths = useRef([
    new Animated.Value(current === 0 ? 28 : 8),
    new Animated.Value(current === 1 ? 28 : 8),
    new Animated.Value(current === 2 ? 28 : 8),
  ]).current;

  const blues = useRef([
    new Animated.Value(current === 0 ? 1 : 0),
    new Animated.Value(current === 1 ? 1 : 0),
    new Animated.Value(current === 2 ? 1 : 0),
  ]).current;

  useEffect(() => {
    Animated.parallel([
      ...widths.map((w, i) =>
        Animated.spring(w, { toValue: i === current ? 28 : 8, useNativeDriver: false }),
      ),
      ...blues.map((b, i) =>
        Animated.timing(b, { toValue: i === current ? 1 : 0, duration: 200, useNativeDriver: false }),
      ),
    ]).start();
  }, [current]);

  return (
    <View style={pd.row}>
      {widths.map((w, i) => {
        const bg = blues[i].interpolate({ inputRange: [0, 1], outputRange: [C.inactive, C.blue] });
        return <Animated.View key={i} style={[pd.dot, { width: w, backgroundColor: bg }]} />;
      })}
    </View>
  );
}
const pd = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { height: 8, borderRadius: 4 },
});

// ─── 1. Splash slide ───────────────────────────────────────────────────────────

function SplashSlide({ onTap }: { onTap: () => void }) {
  const fade = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.spring(scale, { 
        toValue: 1, 
        tension: 50,
        friction: 7,
        useNativeDriver: true 
      }),
    ]).start();
  }, [fade, scale]);

  return (
    <Pressable style={sp.slide} onPress={onTap}>
      <Animated.View style={[sp.center, { opacity: fade, transform: [{ scale }] }]}>
        {/* Logo Image */}
        <Image 
          source={require('../assets/vistaLogo2.png')} 
          style={sp.logo}
          resizeMode="contain"
        />
      </Animated.View>

      {/* Tap hint */}
      <Animated.Text style={[sp.tapHint, { opacity: fade }]}>
        Tap to begin
      </Animated.Text>
    </Pressable>
  );
}
const sp = StyleSheet.create({
  slide: {
    width: W,
    flex: 1,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  center: { 
    alignItems: 'center', 
    justifyContent: 'center',
  },
  logo: {
    width: 160,
    height: 160,
  },
  tapHint: {
    position: 'absolute',
    bottom: 48,
    fontSize: 13,
    color: C.inactive,
    letterSpacing: 0.3,
  },
});

// ─── 2. Country slide ──────────────────────────────────────────────────────────

const COUNTRY_CHIPS = [
  { flag: '🇦🇪', name: 'UAE',      top: 30,  left: 8   },
  { flag: '🇩🇪', name: 'Germany',  top: 14,  left: 175 },
  { flag: '🇫🇷', name: 'France',   top: 115, left: 0   },
  { flag: '🇸🇬', name: 'Schengen', top: 115, left: 200 },
  { flag: '🇮🇳', name: 'India',    top: 205, left: 14  },
  { flag: '🇻🇳', name: 'Vietnam',  top: 210, left: 190 },
];

function CountryChipsVisual() {
  return (
    <View style={cv.container}>
      {/* Passport frame */}
      <View style={cv.passportFrame}>
        {/* Face silhouette */}
        <View style={cv.faceHead} />
        <View style={cv.faceShoulders} />
        {/* Corner marks */}
        <View style={[cv.corner, cv.cornerTL]} />
        <View style={[cv.corner, cv.cornerTR]} />
        <View style={[cv.corner, cv.cornerBL]} />
        <View style={[cv.corner, cv.cornerBR]} />
      </View>

      {/* Floating country chips */}
      {COUNTRY_CHIPS.map((c) => (
        <View key={c.name} style={[cv.chip, { top: c.top, left: c.left }]}>
          <Text style={cv.chipFlag}>{c.flag}</Text>
          <Text style={cv.chipName}>{c.name}</Text>
        </View>
      ))}
    </View>
  );
}
const cv = StyleSheet.create({
  container: {
    width: 320,
    height: 280,
    position: 'relative',
    alignSelf: 'center',
  },
  passportFrame: {
    position: 'absolute',
    width: 112,
    height: 150,
    top: 65,
    left: 104,
    backgroundColor: C.white,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 10,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
    overflow: 'hidden',
  },
  faceHead: {
    position: 'absolute',
    top: 24,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E8DDD4',
  },
  faceShoulders: {
    position: 'absolute',
    bottom: -10,
    width: 80,
    height: 52,
    borderRadius: 40,
    backgroundColor: '#E8DDD4',
  },
  corner: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderColor: C.blue,
  },
  cornerTL: { top: 6, left: 6, borderTopWidth: 2, borderLeftWidth: 2 },
  cornerTR: { top: 6, right: 6, borderTopWidth: 2, borderRightWidth: 2 },
  cornerBL: { bottom: 6, left: 6, borderBottomWidth: 2, borderLeftWidth: 2 },
  cornerBR: { bottom: 6, right: 6, borderBottomWidth: 2, borderRightWidth: 2 },
  chip: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: C.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  chipFlag: { fontSize: 14 },
  chipName: { fontSize: 12, fontWeight: '600', color: C.textMid },
});

function CountrySlide() {
  // Fade-in for a premium, calm entrance
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  return (
    <View style={sl.slide}>
      <Text style={sl.headline}>Choose your{'\n'}destination</Text>
      <Text style={sl.body}>
        Select the country you're applying for. Vista automatically checks
        that country's visa photo requirements.
      </Text>

      {/* Lottie animation — shifted up via flex-start + small paddingTop */}
      <View style={[sl.visualWrapper, { justifyContent: 'flex-start', paddingTop: 8 }]}>
        <Animated.View style={[lottieStyles.container, { opacity: fadeAnim }]}>
          <LottieView
            source={require('../assets/animations/country.json')}
            autoPlay
            loop
            speed={1.35}
            resizeMode="contain"
            style={lottieStyles.animation}
          />
        </Animated.View>
      </View>
    </View>
  );
}

// Shared Lottie styles — reuse ANIMATION_SIZE for other slides too
const lottieStyles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  animation: {
    width: ANIMATION_SIZE,
    height: ANIMATION_SIZE,
  },
});

// ─── 3. Capture slide ──────────────────────────────────────────────────────────

const VALIDATION_PILLS = [
  { ok: true,  label: 'Face centred'      },
  { ok: true,  label: 'Better lighting'   },
  { ok: true,  label: 'Remove glasses'    },
  { ok: false, label: 'Straighten head'   },
];

function CameraFrameVisual() {
  return (
    <View style={cam.outer}>
      {/* Phone bezel */}
      <View style={cam.bezel}>
        {/* Viewfinder */}
        <View style={cam.viewfinder}>
          {/* Grid lines */}
          <View style={[cam.grid, cam.gridH, { top: '33%' }]} />
          <View style={[cam.grid, cam.gridH, { top: '66%' }]} />
          <View style={[cam.grid, cam.gridV, { left: '33%' }]} />
          <View style={[cam.grid, cam.gridV, { left: '66%' }]} />

          {/* Face oval */}
          <View style={cam.ovalWrap}>
            <View style={cam.oval} />
          </View>

          {/* Face silhouette inside oval */}
          <View style={cam.silHead} />
          <View style={cam.silShoulders} />

          {/* Floating validation pills inside frame */}
          <View style={cam.pillsInside}>
            {VALIDATION_PILLS.slice(0, 2).map((p) => (
              <View
                key={p.label}
                style={[cam.pill, p.ok ? cam.pillGreen : cam.pillCoral]}
              >
                <Text style={cam.pillIcon}>{p.ok ? '✓' : '⚠'}</Text>
                <Text style={[cam.pillText, p.ok ? cam.pillTextGreen : cam.pillTextCoral]}>
                  {p.label}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* Pills below frame */}
      <View style={cam.pillsBelow}>
        {VALIDATION_PILLS.slice(2).map((p) => (
          <View
            key={p.label}
            style={[cam.pill, p.ok ? cam.pillGreen : cam.pillCoral]}
          >
            <Text style={cam.pillIcon}>{p.ok ? '✓' : '⚠'}</Text>
            <Text style={[cam.pillText, p.ok ? cam.pillTextGreen : cam.pillTextCoral]}>
              {p.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
const cam = StyleSheet.create({
  outer: { alignSelf: 'center', alignItems: 'center', gap: 12 },
  bezel: {
    width: 200,
    height: 262,
    borderRadius: 28,
    backgroundColor: '#111111',
    padding: 8,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 10,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  viewfinder: {
    flex: 1,
    borderRadius: 22,
    backgroundColor: '#1A1A2E',
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
  },
  grid: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  gridH: { left: 0, right: 0, height: StyleSheet.hairlineWidth },
  gridV: { top: 0, bottom: 0, width: StyleSheet.hairlineWidth },
  ovalWrap: {
    position: 'absolute',
    top: 28,
    left: 24,
    right: 24,
    bottom: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  oval: {
    width: 108,
    height: 148,
    borderRadius: 54,
    borderWidth: 1.5,
    borderColor: C.blue,
    borderStyle: 'dashed',
  },
  silHead: {
    position: 'absolute',
    top: 66,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(200,178,160,0.55)',
  },
  silShoulders: {
    position: 'absolute',
    bottom: 28,
    width: 90,
    height: 50,
    borderRadius: 45,
    backgroundColor: 'rgba(200,178,160,0.35)',
  },
  pillsInside: {
    position: 'absolute',
    top: 10,
    left: 8,
    right: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
  },
  pillsBelow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillGreen: { backgroundColor: C.greenBg },
  pillCoral: { backgroundColor: C.coralBg },
  pillIcon: { fontSize: 10, fontWeight: '700' },
  pillText: { fontSize: 11, fontWeight: '600' },
  pillTextGreen: { color: C.green },
  pillTextCoral: { color: C.coral },
});

function CaptureSlide() {
  // Identical fade-in to CountrySlide for design continuity
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  return (
    <View style={sl.slide}>
      <Text style={sl.headline}>Capture or{'\n'}upload</Text>
      <Text style={sl.body}>
        Use your camera or gallery. Vista guides you in real time
        for a compliant photo.
      </Text>

      {/* Capture animation */}
      <View style={[sl.visualWrapper, { justifyContent: 'flex-start', alignItems: 'center', paddingTop: 4 }]}>
        <Animated.View style={[lottieStyles.container, { opacity: fadeAnim }]}>
          <LottieView
            source={require('../assets/animations/capture2.json')}
            autoPlay
            loop
            speed={1.35}
            resizeMode="contain"
            style={lottieStyles.animation}
          />
        </Animated.View>
      </View>
    </View>
  );
}

// ─── 4. Result slide ───────────────────────────────────────────────────────────

const OUTPUT_CHIPS = [
  { icon: '⬇', label: 'Download JPG' },
  { icon: '🖨', label: 'Print Sheet'  },
  { icon: '✅', label: 'E-Visa Ready' },
  { icon: '↗', label: 'Share'         },
];

function BeforeAfterVisual() {
  return (
    <View style={ba.wrapper}>
      {/* Card */}
      <View style={ba.card}>
        {/* Before */}
        <View style={ba.photoBlock}>
          <View style={[ba.photo, ba.photoBefore]}>
            {/* Noisy background */}
            <View style={ba.noiseBg} />
            {/* Silhouette */}
            <View style={ba.bHead} />
            <View style={ba.bShoulders} />
          </View>
          <Text style={ba.photoLabel}>Before</Text>
        </View>

        {/* Divider arrow */}
        <View style={ba.arrowWrap}>
          <View style={ba.arrowCircle}>
            <Text style={ba.arrowText}>→</Text>
          </View>
        </View>

        {/* After */}
        <View style={ba.photoBlock}>
          <View style={[ba.photo, ba.photoAfter]}>
            {/* Clean white bg — face */}
            <View style={ba.aHead} />
            <View style={ba.aShoulders} />
            {/* Approval badge */}
            <View style={ba.badge}>
              <Text style={ba.badgeText}>✓</Text>
            </View>
          </View>
          <Text style={[ba.photoLabel, { color: C.blue }]}>After</Text>
        </View>
      </View>

      {/* Output chips */}
      <View style={ba.chips}>
        {OUTPUT_CHIPS.map((c) => (
          <View key={c.label} style={ba.chip}>
            <Text style={ba.chipIcon}>{c.icon}</Text>
            <Text style={ba.chipLabel}>{c.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
const ba = StyleSheet.create({
  wrapper: { alignSelf: 'center', alignItems: 'center', gap: 16 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: C.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    padding: 20,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 16,
    elevation: 4,
  },
  photoBlock: { alignItems: 'center', gap: 8 },
  photo: {
    width: 96,
    height: 128,
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },
  photoBefore: { backgroundColor: '#C4A882' },
  photoAfter:  { backgroundColor: C.white    },
  noiseBg: {
    position: 'absolute',
    inset: 0,
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(100,70,40,0.25)',
  },
  bHead: {
    position: 'absolute',
    top: 18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(220,190,160,0.9)',
  },
  bShoulders: {
    position: 'absolute',
    bottom: -8,
    width: 70,
    height: 44,
    borderRadius: 35,
    backgroundColor: 'rgba(200,170,140,0.85)',
  },
  aHead: {
    position: 'absolute',
    top: 20,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E8D8C8',
  },
  aShoulders: {
    position: 'absolute',
    bottom: -8,
    width: 70,
    height: 44,
    borderRadius: 35,
    backgroundColor: '#DECCBC',
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, color: C.white, fontWeight: '700' },
  photoLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.silver,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  arrowWrap: { alignItems: 'center', justifyContent: 'center' },
  arrowCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: { fontSize: 14, color: C.blue, fontWeight: '700' },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: C.bg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipIcon: { fontSize: 12 },
  chipLabel: { fontSize: 12, fontWeight: '600', color: C.textMid },
});

function ResultSlide() {
  // Same fade-in as other slides — cohesive system feel
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  return (
    <View style={sl.slide}>
      <Text style={sl.headline}>Ready in{'\n'}seconds</Text>
      <Text style={sl.body}>
        Vista perfects framing, background and sizing while
        keeping your real face unchanged.
      </Text>

      {/* Lottie animation — completion / confidence moment */}
      <View style={[sl.visualWrapper, { justifyContent: 'flex-start', paddingTop: 8 }]}>
        <Animated.View style={[lottieStyles.container, { opacity: fadeAnim }]}>
          <LottieView
            source={require('../assets/animations/Editing Magic!.json')}
            autoPlay
            loop
            speed={1.0}
            resizeMode="contain"
            style={lottieStyles.animation}
          />
        </Animated.View>
      </View>
    </View>
  );
}

// ─── Shared slide layout styles ────────────────────────────────────────────────
const sl = StyleSheet.create({
  slide: {
    width: W,
    flex: 1,
    backgroundColor: C.white,
    paddingHorizontal: 28,
    paddingTop: 8,
  },
  headline: {
    fontSize: 34,
    fontWeight: '700',
    color: C.black,
    lineHeight: 40,
    letterSpacing: -0.8,
    fontFamily: 'Georgia',
    marginBottom: 12,
  },
  body: {
    fontSize: 15,
    color: C.silver,
    lineHeight: 22,
    fontWeight: '400',
    marginBottom: 28,
    maxWidth: 320,
  },
  visualWrapper: {
    flex: 1,
    justifyContent: 'center',
  },
});

// ─── Screen ────────────────────────────────────────────────────────────────────

export default function OnboardingScreen() {
  const params = useLocalSearchParams();
  const isReplay = params.replay === 'true'; // Check if this is a replay from profile
  
  const [idx, setIdx] = useState(0);
  const listRef = useRef<FlatList<SlideId>>(null);

  const advance = useCallback(() => {
    if (idx < SLIDE_IDS.length - 1) {
      const next = idx + 1;
      listRef.current?.scrollToIndex({ index: next, animated: true });
      setIdx(next);
    } else {
      finish();
    }
  }, [idx, isReplay]);

  const finish = useCallback(async () => {
    if (!isReplay) {
      // First-time onboarding - mark as complete
      await AsyncStorage.setItem('onboarding_complete', '1');
    }
    // Always navigate to home page (country selection)
    router.replace('/(tabs)');
  }, [isReplay]);

  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, []);

  const isSplash = idx === 0;
  const isLast   = idx === SLIDE_IDS.length - 1;

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<SlideId>) => {
      if (item === 'splash')  return <SplashSlide onTap={advance} />;
      if (item === 'country') return <CountrySlide />;
      if (item === 'capture') return <CaptureSlide />;
      return <ResultSlide />;
    },
    [advance],
  );

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: Array<{ index: number | null }> }) => {
      const i = viewableItems[0]?.index;
      if (i != null) setIdx(i);
    },
    [],
  );

  return (
    <SafeAreaView style={root.container} edges={['top', 'bottom']}>
      <StatusBar style="dark" />

      {/* Top bar — close/skip button */}
      <View style={root.topBar}>
        {!isSplash && !isLast ? (
          isReplay ? (
            // Show close button for replay mode
            <Pressable onPress={handleClose} hitSlop={12} style={root.closeBtn}>
              <X size={20} color={C.silver} strokeWidth={2} />
            </Pressable>
          ) : (
            // Show skip button for first-time onboarding
            <Pressable onPress={finish} hitSlop={12}>
              <Text style={root.skipText}>Skip</Text>
            </Pressable>
          )
        ) : (
          <View />
        )}
      </View>

      {/* Fixed progress dots — visible on slides 1-3 only */}
      {!isSplash && (
        <View style={root.dotsBar}>
          <ProgressDots current={idx - 1} />
        </View>
      )}

      {/* Slide list */}
      <FlatList
        ref={listRef}
        data={SLIDE_IDS}
        renderItem={renderItem}
        keyExtractor={(id) => id}
        horizontal
        pagingEnabled
        scrollEnabled={!isSplash}           // splash is tap-only
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
        style={root.list}
      />

      {/* Bottom CTA — hidden on splash */}
      {!isSplash && (
        <View style={root.bottom}>
          <Pressable
            onPress={isLast ? finish : advance}
            style={[root.ctaBtn, isLast && root.ctaBtnBlue]}
          >
            <Text style={root.ctaText}>{isLast ? 'Proceed  →' : 'Continue'}</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

// ─── Root styles ───────────────────────────────────────────────────────────────
const root = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.white },
  topBar: {
    height: 44,
    paddingHorizontal: 28,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    fontSize: 15,
    color: C.silver,
    fontWeight: '500',
  },
  dotsBar: {
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.white,
  },
  list: { flex: 1 },
  bottom: {
    paddingHorizontal: 28,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  ctaBtn: {
    height: 52,
    backgroundColor: C.black,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  ctaBtnPressed: { opacity: 0.82 },
  ctaBtnBlue: {
    backgroundColor: C.blue,
    shadowColor: C.blue,
  },
  ctaText: {
    color: C.white,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  ctaTextBlue: {
    color: C.white,
    letterSpacing: 0.4,
  },
});
