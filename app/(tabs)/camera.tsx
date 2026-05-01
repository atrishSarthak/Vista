/**
 * Vista — Camera Tab Screen
 * 
 * Provides quick access to:
 *  - Live camera capture
 *  - Upload from gallery
 *  - Face guide overlay
 */

import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, Image as ImageIcon } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { useVisaSnapStore } from '../../store/visaSnapStore';

// Vista brand tokens
const C = {
  white: '#FFFFFF',
  black: '#000000',
  blue: '#0099FF',
  silver: '#A6A6A6',
  border: '#F0F0F0',
  bg: '#F5F5F5',
  darkBg: '#000000',
};

export default function CameraTabScreen() {
  const insets = useSafeAreaInsets();
  const selectedCountry = useVisaSnapStore((s) => s.selectedCountry);
  const [showModal, setShowModal] = useState(false);

  const handleAction = (action: 'camera' | 'gallery') => {
    if (!selectedCountry) {
      setShowModal(true);
      return;
    }
    if (action === 'camera') handleOpenCamera();
    if (action === 'gallery') handlePickImage();
  };

  const handleOpenCamera = () => {
    router.push({ pathname: '/capture', params: { countryId: selectedCountry!.id } });
  };

  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 1,
    });

    if (!result.canceled && result.assets[0]) {
      // Navigate directly to capture screen in preview mode
      router.push({
        pathname: '/capture',
        params: { 
          countryId: selectedCountry!.id, 
          imageUri: result.assets[0].uri,
          fromGallery: 'true' // Flag to show preview mode
        },
      });
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* ══ DARK HEADER ══════════════════════════════════════════════════════ */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Image 
          source={require('../../assets/vistaLogo.png')} 
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.headline}>Take or upload{'\n'}your photo</Text>
        <Text style={styles.headerSub}>
          We'll guide you through the perfect visa photo.
        </Text>
      </View>

      {/* ══ SCROLLABLE BODY ══════════════════════════════════════════════════ */}
      <ScrollView 
        style={styles.body}
        contentContainerStyle={[styles.bodyContent, { paddingBottom: 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.actions}>

          {/* ── SELECTED COUNTRY CARD ─────────────────────────────────────── */}
          {selectedCountry && (
            <View style={styles.selectedCountryCard}>
              <View style={styles.selectedCountryLeft}>
                <Text style={styles.selectedCountryFlag}>{selectedCountry.flag}</Text>
                <Text style={styles.selectedCountryText}>
                  You have selected <Text style={{ fontWeight: '700', color: C.black }}>{selectedCountry.name}</Text>
                </Text>
              </View>
              <Pressable onPress={() => router.push('/')}>
                {({ pressed }) => (
                  <Text style={[styles.changeText, pressed && { opacity: 0.6 }]}>
                    Change
                  </Text>
                )}
              </Pressable>
            </View>
          )}
          
          {/* ── CARD 1: OPEN CAMERA ───────────────────────────────────────── */}
          <Pressable onPress={() => handleAction('camera')}>
            {({ pressed }) => (
              <View style={[styles.card, pressed && styles.cardPressed]}>
                <View style={styles.cardHeader}>
                  <View style={[styles.iconWrap, { backgroundColor: '#EFF6FF' }]}>
                    <Camera size={26} color={C.blue} strokeWidth={2} />
                  </View>
                </View>
                <Text style={styles.cardTitle}>Open Camera</Text>
                <Text style={styles.cardSubtitle}>
                  Take a new photo with live guidance
                </Text>
              </View>
            )}
          </Pressable>

          {/* ── CARD 2: UPLOAD FROM GALLERY ───────────────────────────────── */}
          <Pressable onPress={() => handleAction('gallery')}>
            {({ pressed }) => (
              <View style={[styles.card, pressed && styles.cardPressed]}>
                <View style={styles.cardHeader}>
                  <View style={[styles.iconWrap, { backgroundColor: '#F0F0F0' }]}>
                    <ImageIcon size={26} color={C.black} strokeWidth={2} />
                  </View>
                </View>
                <Text style={styles.cardTitle}>Upload from Gallery</Text>
                <Text style={styles.cardSubtitle}>
                  Choose an existing photo to process
                </Text>
              </View>
            )}
          </Pressable>

        </View>
      </ScrollView>

      {/* ══ MODAL ════════════════════════════════════════════════════════════ */}
      <Modal visible={showModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select a country first</Text>
            <Text style={styles.modalDesc}>
              Choose your destination before continuing
            </Text>
            
            <Pressable
              style={{ width: '100%' }}
              onPress={() => {
                setShowModal(false);
                router.push('/');
              }}
            >
              {({ pressed }) => (
                <View style={[styles.modalBtn, pressed && { opacity: 0.85 }]}>
                  <Text style={styles.modalBtnText}>Select Country</Text>
                </View>
              )}
            </Pressable>

            <Pressable onPress={() => setShowModal(false)}>
              {({ pressed }) => (
                <View style={[styles.modalCancelBtn, pressed && { opacity: 0.6 }]}>
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.darkBg },
  
  // ── Header ──────────────────────────────────────────────────────────────────
  header: {
    backgroundColor: C.darkBg,
    paddingHorizontal: 24,
    paddingBottom: 24,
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
  headerSub: {
    fontSize: 14,
    color: C.silver,
    fontWeight: '400',
    lineHeight: 20,
  },
  
  // ── Body ────────────────────────────────────────────────────────────────────
  body: { flex: 1, backgroundColor: C.bg },
  bodyContent: { paddingTop: 24, paddingHorizontal: 16 },
  
  actions: { gap: 16 },

  // ── Selected Country Card ───────────────────────────────────────────────────
  selectedCountryCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  selectedCountryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    paddingRight: 16,
  },
  selectedCountryFlag: {
    fontSize: 24,
  },
  selectedCountryText: {
    fontSize: 14,
    color: '#333333',
    lineHeight: 20,
    flexShrink: 1,
  },
  changeText: {
    fontSize: 14,
    fontWeight: '700',
    color: C.blue,
  },
  
  // ── Cards ───────────────────────────────────────────────────────────────────
  card: {
    backgroundColor: C.white,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardPressed: {
    backgroundColor: '#F9F9F9',
    transform: [{ scale: 0.98 }],
  },
  cardHeader: {
    marginBottom: 16,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: C.black,
    marginBottom: 4,
    letterSpacing: -0.3,
  },
  cardSubtitle: {
    fontSize: 14,
    color: C.silver,
    fontWeight: '400',
  },

  // ── Modal ───────────────────────────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    width: '100%',
    backgroundColor: C.white,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: C.black,
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  modalDesc: {
    fontSize: 15,
    color: C.silver,
    textAlign: 'center',
    marginBottom: 28,
  },
  modalBtn: {
    backgroundColor: C.blue,
    width: '100%',
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: {
    color: C.white,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  modalCancelBtn: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  modalCancelText: {
    color: C.silver,
    fontSize: 15,
    fontWeight: '600',
  },
});
