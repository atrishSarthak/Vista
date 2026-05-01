import { useMutation } from 'convex/react';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import { router, useLocalSearchParams } from 'expo-router';
import LottieView from 'lottie-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Download, Grid3x3 } from 'lucide-react-native';
import { captureRef } from 'react-native-view-shot';

import { api } from '../convex/_generated/api';
import { validatePhoto } from '../lib/api';
import { useVisaSnapStore } from '../store/visaSnapStore';
import type { ValidationFlag, ValidationResult } from '../types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Vista brand tokens
const C = {
  white: '#FFFFFF',
  black: '#000000',
  blue: '#0099FF',
  silver: '#A6A6A6',
  border: '#F0F0F0',
  bg: '#F5F5F5',
};

// Human-readable fix descriptions
function describeFix(item: string): string {
  switch (item) {
    case 'background_replaced':
      return 'Background adjusted';
    case 'resized_to_spec':
      return 'Size formatted';
    case 'image_sharpened':
      return 'Image sharpened';
    case 'face_cropped_to_size':
      return 'Face aligned';
    case 'exif_stripped':
      return 'Metadata cleaned';
    default:
      return item.replace(/_/g, ' ');
  }
}

export default function ResultScreen() {
  const { sessionId, countryId } = useLocalSearchParams<{
    sessionId: string;
    countryId: string;
  }>();

  const originalImageUri  = useVisaSnapStore((s) => s.originalImageUri);
  const setValidation     = useVisaSnapStore((s) => s.setValidation);
  const setProcessedImage = useVisaSnapStore((s) => s.setProcessedImage);
  const processedImageUri = useVisaSnapStore((s) => s.processedImageUri);
  const reset             = useVisaSnapStore((s) => s.reset);

  const updateSession = useMutation(api.sessions.update);

  type Phase = 'loading' | 'success' | 'retake' | 'error';
  const [phase, setPhase]                       = useState<Phase>('loading');
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [errorMessage, setErrorMessage]         = useState<string | null>(null);
  const [processedImageFileUri, setProcessedImageFileUri] = useState<string | null>(null);
  const [savingSingle, setSavingSingle]         = useState(false);
  const [savingSheet, setSavingSheet]           = useState(false);
  const [showSuccessContent, setShowSuccessContent] = useState(false);

  const didRun = useRef(false);
  const gridViewRef = useRef<View>(null);

  // ── Auto-validate on mount ─────────────────────────────────────────────────
  useEffect(() => {
    if (didRun.current || !originalImageUri || !countryId) return;
    didRun.current = true;

    (async () => {
      try {
        const result = await validatePhoto(originalImageUri, countryId);
        setValidationResult(result);
        setValidation(result);

        await updateSession({
          sessionId: sessionId ?? '',
          status: 'validated',
          validationResult: result as unknown as Record<string, unknown>,
          confidenceScore: result.confidence_score,
        });

        if (result.status === 'success') {
          // Save base64 image to file
          if (result.processed_image) {
            const fileUri = `${FileSystem.documentDirectory}result_${Date.now()}.jpg`;
            await FileSystem.writeAsStringAsync(fileUri, result.processed_image, {
              encoding: FileSystem.EncodingType.Base64,
            });
            setProcessedImageFileUri(fileUri);
            setProcessedImage(fileUri);
          }
          setPhase('success');
        } else if (result.status === 'retake_required') {
          setPhase('retake');
        } else {
          setPhase('retake');
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Validation failed';
        setErrorMessage(msg);
        setPhase('error');
      }
    })();
  }, [originalImageUri, countryId, sessionId, setValidation, updateSession, setProcessedImage]);

  // ── Save single photo to gallery ───────────────────────────────────────────
  const handleSaveSingle = useCallback(async () => {
    const uri = processedImageFileUri ?? processedImageUri;
    if (!uri) return;
    setSavingSingle(true);
    try {
      const { granted } = await MediaLibrary.requestPermissionsAsync();
      if (!granted) {
        Alert.alert('Permission required', 'Allow photo library access to save your photo.');
        return;
      }
      await MediaLibrary.saveToLibraryAsync(uri);
      await updateSession({ sessionId: sessionId ?? '', status: 'downloaded' });
      Alert.alert('Saved!', 'Your passport photo has been saved to your gallery.');
    } catch {
      Alert.alert('Error', 'Failed to save photo. Please try again.');
    } finally {
      setSavingSingle(false);
    }
  }, [processedImageFileUri, processedImageUri, sessionId, updateSession]);

  // ── Generate and save passport sheet ───────────────────────────────────────
  const handleSaveSheet = useCallback(async () => {
    const uri = processedImageFileUri ?? processedImageUri;
    if (!uri || !gridViewRef.current) return;
    setSavingSheet(true);
    try {
      const { granted } = await MediaLibrary.requestPermissionsAsync();
      if (!granted) {
        Alert.alert('Permission required', 'Allow photo library access to save your photo.');
        return;
      }
      
      // Capture the 2x2 grid view as an image
      const gridImageUri = await captureRef(gridViewRef, {
        format: 'jpg',
        quality: 1,
      });
      
      // Save the grid image to gallery
      await MediaLibrary.saveToLibraryAsync(gridImageUri);
      await updateSession({ sessionId: sessionId ?? '', status: 'downloaded' });
      Alert.alert('Saved!', 'Your passport sheet (2×2 grid) has been saved to your gallery.');
    } catch (error) {
      console.error('Error saving passport sheet:', error);
      Alert.alert('Error', 'Failed to save passport sheet. Please try again.');
    } finally {
      setSavingSheet(false);
    }
  }, [processedImageFileUri, processedImageUri, sessionId, updateSession]);

  // ── Start over ─────────────────────────────────────────────────────────────
  const handleStartOver = useCallback(() => {
    reset();
    router.replace('/');
  }, [reset]);

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Loading ── */}
        {phase === 'loading' && (
          <View style={styles.centeredState}>
            <LottieView
              source={require('../assets/animations/result.json')}
              autoPlay
              loop
              style={{ width: 200, height: 200 }}
            />
            <Text style={styles.loadingTitle}>Analyzing your photo…</Text>
            <Text style={styles.loadingSubtitle}>This will only take a moment</Text>
          </View>
        )}

        {/* ── Success ── */}
        {phase === 'success' && validationResult && (
          <>
            {/* Success Animation - plays once then shows content */}
            {!showSuccessContent && (
              <View style={styles.centeredState}>
                <LottieView
                  source={require('../assets/animations/success.json')}
                  autoPlay
                  loop={false}
                  style={{ width: 160, height: 160 }}
                  onAnimationFinish={() => {
                    // Small delay for smoother UX
                    setTimeout(() => {
                      setShowSuccessContent(true);
                    }, 200);
                  }}
                />
                <Text style={styles.loadingTitle}>Processing complete!</Text>
              </View>
            )}

            {/* Success Content - shown after animation completes */}
            {showSuccessContent && (
              <>
                {/* Success Header */}
                <View style={styles.successHeader}>
                  <Text style={styles.successIcon}>✓</Text>
                  <Text style={styles.resultTitle}>Photo Accepted</Text>
                  <Text style={styles.resultSubtitle}>Your photo meets all requirements</Text>
                </View>

                {/* Processed Image */}
                {processedImageFileUri && (
                  <View style={styles.imageCard}>
                    <Image
                      source={{ uri: processedImageFileUri }}
                      style={styles.processedImage}
                      resizeMode="contain"
                    />
                  </View>
                )}

                {/* Hidden 2x2 Grid for Passport Sheet (off-screen) */}
                <View style={styles.hiddenGridContainer}>
                  <View 
                    ref={gridViewRef}
                    style={styles.passportGrid}
                    collapsable={false}
                  >
                    {processedImageFileUri && [0, 1, 2, 3].map((index) => (
                      <Image
                        key={index}
                        source={{ uri: processedImageFileUri }}
                        style={styles.gridImage}
                        resizeMode="cover"
                      />
                    ))}
                  </View>
                </View>

                {/* Processing Details */}
                {validationResult.applied_fixes && validationResult.applied_fixes.length > 0 && (
                  <View style={styles.detailsCard}>
                    <Text style={styles.detailsTitle}>Processing Details</Text>
                    <View style={styles.fixesList}>
                      {validationResult.applied_fixes.map((fix) => (
                        <View key={fix} style={styles.fixRow}>
                          <Text style={styles.fixIcon}>✓</Text>
                          <Text style={styles.fixText}>{describeFix(fix)}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {/* Download Options */}
                <View style={styles.actionsSection}>
                  <Text style={styles.actionsTitle}>Download Options</Text>
                  
                  {/* Single Photo */}
                  <Pressable
                    onPress={handleSaveSingle}
                    style={[styles.actionCard, savingSingle && styles.actionCardDisabled]}
                    disabled={savingSingle}
                  >
                    {({ pressed }) => (
                      <View style={[styles.actionCardInner, pressed && { opacity: 0.7 }]}>
                        <View style={styles.actionIconWrap}>
                          <Download size={24} color={C.blue} strokeWidth={2} />
                        </View>
                        <View style={styles.actionContent}>
                          <Text style={styles.actionTitle}>Download Single Photo</Text>
                          <Text style={styles.actionSubtitle}>Save one passport photo to gallery</Text>
                        </View>
                        {savingSingle && <ActivityIndicator color={C.blue} />}
                      </View>
                    )}
                  </Pressable>

                  {/* Passport Sheet */}
                  <Pressable
                    onPress={handleSaveSheet}
                    style={[styles.actionCard, savingSheet && styles.actionCardDisabled]}
                    disabled={savingSheet}
                  >
                    {({ pressed }) => (
                      <View style={[styles.actionCardInner, pressed && { opacity: 0.7 }]}>
                        <View style={styles.actionIconWrap}>
                          <Grid3x3 size={24} color={C.blue} strokeWidth={2} />
                        </View>
                        <View style={styles.actionContent}>
                          <Text style={styles.actionTitle}>Download Passport Sheet</Text>
                          <Text style={styles.actionSubtitle}>2×2 grid for printing</Text>
                        </View>
                        {savingSheet && <ActivityIndicator color={C.blue} />}
                      </View>
                    )}
                  </Pressable>
                </View>

                {/* Start Over */}
                <View style={styles.footerSection}>
                  <Pressable onPress={handleStartOver}>
                    {({ pressed }) => (
                      <Text style={[styles.startOverText, pressed && { opacity: 0.6 }]}>
                        Start Over
                      </Text>
                    )}
                  </Pressable>
                </View>
              </>
            )}
          </>
        )}

        {/* ── Retake Required ── */}
        {phase === 'retake' && validationResult && (
          <>
            <View style={styles.centeredState}>
              <LottieView
                source={require('../assets/animations/reject.json')}
                autoPlay
                loop={false}
                style={{ width: 160, height: 160 }}
              />
              <Text style={styles.resultTitle}>Photo Rejected</Text>
              <Text style={styles.retakeSubtitle}>Please fix the following issues</Text>
            </View>

            {/* Flag list */}
            {validationResult.flags && validationResult.flags.length > 0 && (
              <View style={styles.flagsSection}>
                {validationResult.flags.map((flag: ValidationFlag, index: number) => (
                  <View
                    key={`${flag.code}-${index}`}
                    style={[
                      styles.flagCard,
                      flag.severity === 'error' && styles.flagCardHard,
                    ]}
                  >
                    <Text style={styles.flagIcon}>
                      {flag.severity === 'error' ? '⚠️' : '💡'}
                    </Text>
                    <Text style={styles.flagText}>{flag.message}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Retake action */}
            <View style={styles.actionsSection}>
              <Pressable onPress={() => router.back()} style={styles.primaryBtn}>
                {({ pressed }) => (
                  <View style={[styles.primaryBtnInner, pressed && { opacity: 0.85 }]}>
                    <Text style={styles.primaryBtnText}>Retake Photo</Text>
                  </View>
                )}
              </Pressable>
              
              <Pressable onPress={handleStartOver} style={{ marginTop: 12 }}>
                {({ pressed }) => (
                  <Text style={[styles.startOverText, pressed && { opacity: 0.6 }]}>
                    Start Over
                  </Text>
                )}
              </Pressable>
            </View>
          </>
        )}

        {/* ── Error ── */}
        {phase === 'error' && (
          <View style={styles.centeredState}>
            <Text style={styles.errorIcon}>⚠️</Text>
            <Text style={styles.resultTitle}>Could not validate photo</Text>
            {errorMessage && (
              <Text style={styles.errorSubtitle}>{errorMessage}</Text>
            )}
            <Pressable onPress={() => router.back()} style={styles.primaryBtn}>
              {({ pressed }) => (
                <View style={[styles.primaryBtnInner, pressed && { opacity: 0.85 }]}>
                  <Text style={styles.primaryBtnText}>Go Back & Retry</Text>
                </View>
              )}
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: C.bg,
  },
  scroll: { 
    paddingBottom: 48, 
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },

  // ── Loading ──
  centeredState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  loadingTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: C.black,
    textAlign: 'center',
  },
  loadingSubtitle: {
    fontSize: 15,
    color: C.silver,
    textAlign: 'center',
  },

  // ── Success Header ──
  successHeader: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  successIcon: {
    fontSize: 64,
    color: '#10B981',
    marginBottom: 8,
  },
  resultTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: C.black,
    textAlign: 'center',
  },
  resultSubtitle: {
    fontSize: 15,
    color: C.silver,
    textAlign: 'center',
  },

  // ── Hidden Grid Container (off-screen for capture) ──
  hiddenGridContainer: {
    position: 'absolute',
    left: -10000, // Off-screen
    top: -10000,
  },
  passportGrid: {
    width: 800, // High resolution for printing
    height: 800,
    backgroundColor: C.white,
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 10,
  },
  gridImage: {
    width: 390, // (800 - 20 padding - 10 gap) / 2
    height: 390,
    margin: 5,
  },

  // ── Image Card ──
  imageCard: {
    backgroundColor: C.white,
    borderRadius: 20,
    padding: 16,
    marginTop: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  processedImage: {
    width: '100%',
    height: 400,
    borderRadius: 12,
  },

  // ── Details Card ──
  detailsCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 20,
    marginTop: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  detailsTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: C.silver,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 16,
  },
  fixesList: {
    gap: 12,
  },
  fixRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fixIcon: {
    fontSize: 16,
    color: '#10B981',
  },
  fixText: {
    fontSize: 15,
    color: C.black,
    fontWeight: '500',
  },

  // ── Actions Section ──
  actionsSection: {
    marginTop: 24,
    gap: 12,
  },
  actionsTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.black,
    marginBottom: 8,
  },
  actionCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  actionCardDisabled: {
    opacity: 0.6,
  },
  actionCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 16,
  },
  actionIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionContent: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: C.black,
    marginBottom: 2,
  },
  actionSubtitle: {
    fontSize: 13,
    color: C.silver,
  },

  // ── Flags Section ──
  flagsSection: {
    marginTop: 20,
    gap: 12,
  },
  flagCard: {
    backgroundColor: C.white,
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#FFB800',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  flagCardHard: {
    borderLeftColor: '#FF4444',
  },
  flagIcon: {
    fontSize: 18,
  },
  flagText: {
    flex: 1,
    fontSize: 14,
    color: C.black,
    lineHeight: 20,
    fontWeight: '500',
  },

  // ── Buttons ──
  primaryBtn: {
    backgroundColor: C.blue,
    borderRadius: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryBtnInner: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: C.white,
    fontWeight: '700',
    fontSize: 16,
  },

  // ── Footer ──
  footerSection: {
    marginTop: 32,
    alignItems: 'center',
  },
  startOverText: {
    fontSize: 15,
    fontWeight: '600',
    color: C.silver,
    textAlign: 'center',
    paddingVertical: 12,
  },

  // ── Error ──
  errorIcon: { 
    fontSize: 64,
    marginBottom: 16,
  },
  errorSubtitle: {
    fontSize: 14,
    color: C.silver,
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 280,
    marginBottom: 24,
  },
  retakeSubtitle: {
    fontSize: 15,
    color: C.silver,
    textAlign: 'center',
    marginBottom: 8,
  },
});
