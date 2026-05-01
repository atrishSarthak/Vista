import { useMutation, useQuery } from 'convex/react';
import { CameraType, CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LottieView from 'lottie-react-native';
import { Image as GalleryIcon, RefreshCw } from 'lucide-react-native';

import { api } from '../convex/_generated/api';
import { sendLiveFrame } from '../lib/api';
import { useVisaSnapStore } from '../store/visaSnapStore';
import type { LiveValidationResult } from '../types';

const { width } = Dimensions.get('window');

const MASK_SIZE = width * 0.72;

const HARD_PRIORITY = [
  'single_face',
  'face_detected',
  'glasses',
  'hat',
  'smile',
  'eyes_open',
  'head_pose',
  'ears',
];

export default function CaptureScreen() {
  const { countryId, imageUri, fromGallery } = useLocalSearchParams<{ 
    countryId: string;
    imageUri?: string;
    fromGallery?: string;
  }>();
  const country       = useQuery(api.countries.getById, countryId ? { id: countryId } : 'skip');
  const createSession = useMutation(api.sessions.create);

  const setSession       = useVisaSnapStore((s) => s.setSession);
  const setOriginalImage = useVisaSnapStore((s) => s.setOriginalImage);

  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing]       = useState<CameraType>('front');
  const [previewUri, setPreviewUri] = useState<string | null>(imageUri || null);
  const [confirming, setConfirming] = useState(false);

  // If image came from gallery, immediately show preview
  useEffect(() => {
    if (imageUri && fromGallery === 'true') {
      setPreviewUri(imageUri);
    }
  }, [imageUri, fromGallery]);

  const cameraRef    = useRef<CameraView>(null);
  const cameraLocked = useRef(false); // prevents live interval + shutter from racing

  // ── Live validation state ──────────────────────────────────────────────────
  const [liveResult, setLiveResult] = useState<LiveValidationResult | null>(null);
  const headTiltDegrees = liveResult?.head_tilt_degrees ?? 0;
  const faceCentered    = liveResult?.face_centered ?? true;
  const captureAllowed  = liveResult === null || liveResult.capture_allowed;

  // ── Compute priority-ordered top flags ────────────────────────────────────
  const allFlags = [
    ...(liveResult?.hard_flags ?? []),
    ...(liveResult?.soft_flags ?? []),
  ];
  let topFlags = [
    ...HARD_PRIORITY.flatMap((rule) => allFlags.filter((f) => f.rule === rule)),
    ...allFlags.filter((f) => !HARD_PRIORITY.includes(f.rule)),
  ];

  // If face_detected is failing, hide single_face failure since it's redundant
  if (topFlags.some(f => f.rule === 'face_detected')) {
    topFlags = topFlags.filter(f => f.rule !== 'single_face');
  }

  topFlags = topFlags.slice(0, 3);

  // ── Live frame interval ───────────────────────────────────────────────────
  useEffect(() => {
    if (previewUri) return;

    const intervalId = setInterval(async () => {
      if (cameraLocked.current) return; // shutter in progress — skip this tick
      cameraLocked.current = true;
      try {
        const pic = await cameraRef.current?.takePictureAsync({
          base64: true,
          quality: 0.25,
          skipProcessing: true,
          shutterSound: false,
        });
        if (pic?.base64 && countryId) {
          const result = await sendLiveFrame(pic.base64, countryId);
          setLiveResult(result);
        }
      } catch {
        // silently ignore live frame errors
      } finally {
        cameraLocked.current = false;
      }
    }, 500);

    return () => clearInterval(intervalId);
  }, [previewUri, countryId]);

  // ── Camera handlers ────────────────────────────────────────────────────────
  const handleCapture = useCallback(async () => {
    if (!captureAllowed) return;
    cameraLocked.current = true; // block live frames during shutter
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const photo = await cameraRef.current?.takePictureAsync({ quality: 1, exif: false });
      if (photo) setPreviewUri(photo.uri);
    } catch {
      Alert.alert('Error', 'Failed to capture photo. Please try again.');
      cameraLocked.current = false; // release lock on error so live frames resume
    }
  }, [captureAllowed]);

  const handleUpload = useCallback(async () => {
    const { granted } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!granted) {
      Alert.alert('Permission required', 'Allow photo library access to upload a photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 1,
    });
    if (!result.canceled && result.assets[0]) {
      setPreviewUri(result.assets[0].uri);
    }
  }, []);

  const handleConfirm = useCallback(async () => {
    if (!previewUri || !countryId) return;
    setConfirming(true);
    try {
      const { sessionId } = await createSession({ countryId });
      setSession(sessionId);
      setOriginalImage(previewUri);
      router.push({ pathname: '/result', params: { sessionId, countryId } });
    } catch {
      Alert.alert('Error', 'Could not create session. Check your connection.');
    } finally {
      setConfirming(false);
    }
  }, [previewUri, countryId, createSession, setSession, setOriginalImage]);

  // ── Permission gate ────────────────────────────────────────────────────────
  if (!permission) return <View style={styles.bgContainer} />;

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.bgContainer}>
        <View style={styles.permissionBody}>
          <Text style={{ fontSize: 64 }}>📷</Text>
          <Text style={styles.titleText}>Camera Access</Text>
          <Text style={styles.subtitleText}>We need camera access to capture your photo.</Text>
          <Pressable onPress={requestPermission} style={[styles.primaryBtn, { paddingHorizontal: 32 }]}>
            <Text style={styles.primaryBtnText}>Allow Camera</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ── Photo Confirm State ────────────────────────────────────────────────────
  if (previewUri) {
    return (
      <SafeAreaView style={styles.bgContainer}>
        <View style={styles.header}>
          <Pressable onPress={() => setPreviewUri(null)} style={styles.backBtn}>
            <Text style={styles.backText}>Retake</Text>
          </Pressable>
        </View>
        <View style={styles.previewContent}>
          <View style={[styles.card, { aspectRatio: 3 / 4 }]}>
            <Image source={{ uri: previewUri }} style={styles.previewImage} resizeMode="cover" />
          </View>
        </View>
        <View style={styles.previewActions}>
          <Pressable onPress={() => setPreviewUri(null)} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Try Again</Text>
          </Pressable>
          <Pressable
            onPress={handleConfirm}
            style={[styles.primaryBtn, { flex: 1 }, confirming && { opacity: 0.7 }]}
            disabled={confirming}
          >
            {confirming ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>Use Photo</Text>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ── Live Camera State ──────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.bgContainer}>
      {/* Top Bar */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backIcon}>✕</Text>
        </Pressable>
        {country && (
          <View style={styles.countryBadge}>
            <Text style={styles.countryBadgeText}>
              {country.flag} {country.name}
            </Text>
          </View>
        )}
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        {/* Main Focus Area */}
        <View style={styles.cardContainer}>
          {/* Black Camera Card */}
          <View style={styles.card}>
            <View style={styles.cameraWrapper}>
              {/* Inner Camera Mask */}
              <View style={styles.cameraMask}>
                <CameraView
                  ref={cameraRef}
                  style={styles.camera}
                  facing={facing}
                  animateShutter={false}
                />
                {/* Subtle Inner Frame */}
                <View style={styles.innerFrame} />

                {/* Head Tilt / Alignment Indicator */}
                <View style={styles.tiltAxis} />
              </View>

              {/* Lottie Absolute Overlay */}
              <View style={styles.lottieOverlay}>
                <LottieView
                  source={require('../assets/animations/faceGuide.json')}
                  autoPlay
                  loop
                  style={{ width: '100%', height: '100%', transform: [{ scale: 1.85 }] }}
                />
              </View>

              {/* ── Grid lines overlay ─────────────────────────────────── */}
              <View style={styles.gridOverlay} pointerEvents="none">
                <View style={[styles.gridLine, styles.gridLineV, { left: '33.3%' }]} />
                <View style={[styles.gridLine, styles.gridLineV, { left: '66.6%' }]} />
                <View style={[styles.gridLine, styles.gridLineH, { top: '33.3%' }]} />
                <View style={[styles.gridLine, styles.gridLineH, { top: '66.6%' }]} />
              </View>

              {/* ── Face oval guide ────────────────────────────────────── */}
              <View style={styles.ovalGuideOverlay} pointerEvents="none">
                <View
                  style={[
                    styles.ovalGuide,
                    { borderColor: faceCentered ? '#00FF88' : '#FF4444' },
                  ]}
                />
              </View>

              {/* ── Tilt indicator ─────────────────────────────────────── */}
              {Math.abs(headTiltDegrees) > 3 && (
                <View style={styles.tiltOverlay} pointerEvents="none">
                  <View
                    style={[
                      styles.tiltLine,
                      {
                        borderColor:
                          Math.abs(headTiltDegrees) > 5 ? '#FF4444' : '#FFB800',
                        transform: [{ rotate: `${headTiltDegrees}deg` }],
                      },
                    ]}
                  >
                    <Text style={styles.tiltLabel}>
                      {`${Math.abs(headTiltDegrees).toFixed(1)}°`}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* ── Live flag banners ──────────────────────────────────────────── */}
        <View style={styles.liveBannersContainer}>
          {topFlags.map((flag) => (
            <Animated.View
              key={flag.rule}
              style={[
                styles.liveBanner,
                flag.severity === 'hard' && styles.liveBannerHard,
              ]}
            >
              <Text style={styles.liveBannerIcon}>
                {flag.severity === 'hard' ? '⚠️' : '💡'}
              </Text>
              <Text style={styles.liveBannerText}>{flag.message}</Text>
            </Animated.View>
          ))}
          {topFlags.length === 0 && (
            <View style={styles.liveBannerReady}>
              <Text style={styles.liveBannerReadyIcon}>✓</Text>
              <Text style={styles.liveBannerReadyText}>Ready to capture</Text>
            </View>
          )}
        </View>

        {/* Bottom Actions */}
        <View style={styles.actionsContainer}>
          {/* Capture label */}
          <Text
            style={[
              styles.captureLabel,
              { color: captureAllowed ? '#00FF88' : '#FF4444' },
            ]}
          >
            {captureAllowed ? '✓ Ready to capture' : 'Fix issues to capture'}
          </Text>

          {/* Controls Row */}
          <View style={styles.controlsRow}>
            {/* Upload Button (Left) */}
            <Pressable onPress={handleUpload} style={styles.sideBtn}>
              <GalleryIcon color="#000" size={24} />
            </Pressable>

            {/* Shutter Button (Center) */}
            <Pressable
              onPress={handleCapture}
              disabled={!captureAllowed}
            >
              <View
                style={[
                  styles.shutterBtn,
                  !captureAllowed && styles.shutterBtnDisabled,
                ]}
              >
                <View style={styles.shutterInner} />
              </View>
            </Pressable>

            {/* Camera Switch (Right) */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setFacing((f) => (f === 'front' ? 'back' : 'front'));
              }}
              style={styles.sideBtn}
            >
              <RefreshCw color="#000" size={24} />
            </Pressable>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bgContainer: {
    flex: 1,
    backgroundColor: '#FAFAFA',
  },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  backBtn: { padding: 8, marginLeft: -8 },
  backIcon: { fontSize: 24, color: '#000' },
  backText: { fontSize: 16, color: '#0099ff', fontWeight: '600' },
  countryBadge: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 2,
  },
  countryBadgeText: { fontSize: 14, fontWeight: '600', color: '#000' },

  // ── Main Content Layout ──
  content: {
    flex: 1,
    paddingBottom: 220,
  },
  cardContainer: {
    alignItems: 'center',
    paddingTop: 10,
  },
  card: {
    width: '90%',
    height: width * 1.15,
    backgroundColor: '#000000',
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  cameraWrapper: {
    width: MASK_SIZE,
    height: MASK_SIZE,
    position: 'relative',
  },
  cameraMask: {
    width: '100%',
    height: '100%',
    borderRadius: MASK_SIZE / 2,
    overflow: 'hidden',
  },
  camera: {
    flex: 1,
  },
  innerFrame: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: MASK_SIZE / 2,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  lottieOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: MASK_SIZE,
    height: MASK_SIZE,
    overflow: 'visible',
    pointerEvents: 'none',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tiltAxis: {
    position: 'absolute',
    top: 18,
    width: 24,
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: 2,
    alignSelf: 'center',
  },

  // ── Grid overlay ──
  gridOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: MASK_SIZE,
    height: MASK_SIZE,
  },
  gridLine: {
    position: 'absolute',
    opacity: 0.25,
    backgroundColor: 'white',
  },
  gridLineV: {
    width: StyleSheet.hairlineWidth,
    height: '100%',
  },
  gridLineH: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },

  // ── Oval guide overlay ──
  ovalGuideOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: MASK_SIZE,
    height: MASK_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ovalGuide: {
    width: MASK_SIZE * 0.72,
    height: MASK_SIZE * 0.88,
    borderRadius: (MASK_SIZE * 0.72) / 2,
    borderWidth: 2.5,
    backgroundColor: 'transparent',
  },

  // ── Tilt overlay ──
  tiltOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: MASK_SIZE,
    height: MASK_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tiltLine: {
    width: '70%',
    height: 2,
    borderTopWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  tiltLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 6,
    color: 'white',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 4,
    borderRadius: 4,
  },

  // ── Live banners ──
  liveBannersContainer: {
    paddingHorizontal: 16,
    gap: 8,
    paddingTop: 12,
  },
  liveBanner: {
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#FFB800',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  liveBannerHard: {
    borderLeftColor: '#FF4444',
  },
  liveBannerIcon: {
    fontSize: 16,
  },
  liveBannerText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    lineHeight: 20,
  },
  liveBannerReady: {
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#86EFAC',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  liveBannerReadyIcon: {
    fontSize: 16,
    color: '#16A34A',
  },
  liveBannerReadyText: {
    color: '#16A34A',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },

  // ── Bottom Actions ──
  actionsContainer: {
    position: 'absolute',
    bottom: 24, // Shifted further down to avoid flag overlap
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 12,
    zIndex: 999,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: 300,
  },
  sideBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#EBEBEB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterBtn: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#0A84FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 6,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 12,
    elevation: 8,
  },
  shutterBtnDisabled: {
    backgroundColor: '#555555',
    opacity: 0.6,
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'transparent',
  },
  captureLabel: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 4,
  },

  // ── Permission / Previews ──
  permissionBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  titleText: { fontSize: 24, fontWeight: '700', color: '#000' },
  subtitleText: { fontSize: 16, color: '#666' },
  primaryBtn: {
    backgroundColor: '#0099ff',
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },

  previewContent: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  previewImage: { flex: 1, width: '100%', height: '100%', borderRadius: 28 },
  previewActions: { flexDirection: 'row', gap: 16, padding: 24 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: '#EBEBEB',
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#000', fontSize: 16, fontWeight: '600' },
});
