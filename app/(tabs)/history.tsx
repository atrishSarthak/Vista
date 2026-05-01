/**
 * Vista — History Tab Screen
 * 
 * Shows previously generated visa photos with:
 *  - Country name
 *  - Generation date
 *  - Re-download option
 */

import { StatusBar } from 'expo-status-bar';
import React from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Download, Clock } from 'lucide-react-native';

// Vista brand tokens
const C = {
  white: '#FFFFFF',
  black: '#000000',
  blue: '#0099FF',
  silver: '#A6A6A6',
  border: '#F0F0F0',
  bg: '#FAFAFA',
};

// Mock data - replace with actual data from your store/database
const mockHistory = [
  // Empty for now - will show empty state
];

export default function HistoryTabScreen() {
  const insets = useSafeAreaInsets();
  
  const renderItem = ({ item }: any) => (
    <View style={styles.historyCard}>
      <Image source={{ uri: item.imageUri }} style={styles.thumbnail} />
      <View style={styles.cardContent}>
        <Text style={styles.countryName}>{item.countryName}</Text>
        <View style={styles.dateRow}>
          <Clock size={12} color={C.silver} strokeWidth={2} />
          <Text style={styles.dateText}>{item.date}</Text>
        </View>
      </View>
      <Pressable style={styles.downloadBtn}>
        <Download size={20} color={C.blue} strokeWidth={2} />
      </Pressable>
    </View>
  );

  const renderEmpty = () => (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Clock size={48} color={C.silver} strokeWidth={1.5} />
      </View>
      <Text style={styles.emptyTitle}>No history yet</Text>
      <Text style={styles.emptySubtitle}>
        Your generated visa photos will appear here
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Fixed Header */}
      <View style={[styles.fixedHeaderContainer, { paddingTop: insets.top }]}>
        <View style={styles.floatingHeader}>
          <Image 
            source={require('../../assets/vistaLogo.png')} 
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.headline}>Your photo{'\n'}history</Text>
          <Text style={styles.subtitle}>
            Access and download your previously generated photos.
          </Text>
        </View>
      </View>

      {/* History List */}
      <FlatList
        data={mockHistory}
        renderItem={renderItem}
        keyExtractor={(item, index) => index.toString()}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={renderEmpty}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.black,
  },
  
  // Fixed Header Container
  fixedHeaderContainer: {
    backgroundColor: C.black,
  },

  // Floating Header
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

  // List
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 120, // space for tab bar
    gap: 12,
    backgroundColor: C.white,
  },

  // History Card
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
    gap: 12,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  thumbnail: {
    width: 60,
    height: 60,
    borderRadius: 10,
    backgroundColor: C.bg,
  },
  cardContent: {
    flex: 1,
    gap: 4,
  },
  countryName: {
    fontSize: 16,
    fontWeight: '600',
    color: C.black,
    letterSpacing: -0.2,
    fontFamily: 'Inter-SemiBold',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateText: {
    fontSize: 13,
    color: C.silver,
    fontWeight: '400',
    fontFamily: 'Inter-Regular',
  },
  downloadBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Empty State
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
    gap: 12,
  },
  emptyIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: C.black,
    letterSpacing: -0.3,
    fontFamily: 'Inter-Bold',
  },
  emptySubtitle: {
    fontSize: 14,
    color: C.silver,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 240,
    fontFamily: 'Inter-Regular',
  },
});
