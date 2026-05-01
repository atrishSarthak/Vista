/**
 * Vista — Profile & Settings
 * Full rebuild — clean iOS-style grouped settings layout.
 */

import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ChevronRight,
  FileText,
  HelpCircle,
  Info,
  Settings,
  Shield,
  User,
} from 'lucide-react-native';
import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ─── Tokens ────────────────────────────────────────────────────────────────────
const C = {
  white:    '#FFFFFF',
  black:    '#000000',
  blue:     '#0099FF',
  silver:   '#A6A6A6',
  muted:    '#BCBCBC',
  border:   '#EFEFEF',
  bg:       '#F5F5F5',
  iconBg:   '#F0F0F0',
  blueBg:   '#EFF6FF',
  darkBg:   '#000000',
};

// ─── Reusable row ──────────────────────────────────────────────────────────────
type RowProps = {
  icon: React.ReactElement;
  title: string;
  subtitle?: string;
  titleColor?: string;
  onPress?: () => void;
  isLast?: boolean;
};

function Row({ icon, title, subtitle, titleColor, onPress, isLast }: RowProps) {
  return (
    <Pressable onPress={onPress}>
      {({ pressed }) => (
        <View
          style={[
            R.row,
            !isLast && R.rowDivider,
            pressed && R.rowPressed,
          ]}
        >
          {/* Left icon bubble */}
          <View style={R.iconBubble}>{icon}</View>

          {/* Text stack */}
          <View style={R.textStack}>
            <Text style={[R.rowTitle, titleColor ? { color: titleColor } : null]}>
              {title}
            </Text>
            {subtitle ? <Text style={R.rowSub}>{subtitle}</Text> : null}
          </View>

          {/* Right chevron */}
          <ChevronRight
            size={20}
            color={titleColor ?? C.muted}
            strokeWidth={2}
          />
        </View>
      )}
    </Pressable>
  );
}

const R = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    minHeight: 56,
    backgroundColor: C.white,
    gap: 12,
  },
  rowDivider: {
    borderBottomWidth: 1, // Using 1 instead of hairlineWidth for reliable rendering
    borderBottomColor: C.border,
  },
  rowPressed: { backgroundColor: C.bg },
  iconBubble: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.iconBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textStack: { 
    flex: 1, 
    flexShrink: 1, 
    alignItems: 'flex-start',
    gap: 2,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: C.black,
    letterSpacing: -0.1,
  },
  rowSub: {
    fontSize: 13,
    color: C.silver,
    fontWeight: '400',
  },
});

// ─── Section wrapper ───────────────────────────────────────────────────────────
function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={P.section}>
      <Text style={P.sectionLabel}>{label}</Text>
      <View style={P.card}>{children}</View>
    </View>
  );
}

// ─── Screen ────────────────────────────────────────────────────────────────────
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={P.screen}>
      <StatusBar style="light" />

      {/* ══ DARK HEADER ══════════════════════════════════════════════════════ */}
      <View style={[P.header, { paddingTop: insets.top + 14 }]}>
        <Image 
          source={require('../../assets/vistaLogo.png')} 
          style={P.logo}
          resizeMode="contain"
        />
        <Text style={P.headline}>Profile &amp;{'\n'}Settings</Text>
        <Text style={P.headerSub}>Manage your account and preferences.</Text>
      </View>

      {/* ══ SCROLLABLE BODY ══════════════════════════════════════════════════ */}
      <ScrollView
        style={P.body}
        contentContainerStyle={[P.bodyContent, { paddingBottom: 120 }]}
        showsVerticalScrollIndicator={false}
      >

        {/* ── 1. User card ─────────────────────────────────────────────── */}
        <View style={P.userCard}>
          <View style={P.avatar}>
            <User size={28} color={C.white} strokeWidth={2} />
          </View>
          <View style={P.userText}>
            <Text style={P.userName}>Guest User</Text>
            <Text style={P.userSub}>Sign in to save your photos</Text>
          </View>
        </View>

        {/* ── 2. Learn How row ─────────────────────────────────────────── */}
        <View style={[P.card, { marginBottom: 24 }]}>
          <Row
            icon={<Info size={22} color={C.blue} strokeWidth={2} />}
            title="Learn how Vista works"
            subtitle="Quick walkthrough of the app"
            titleColor={C.blue}
            onPress={() => router.push('/onboarding?replay=true')}
            isLast
          />
        </View>

        {/* ── 3. Account section ───────────────────────────────────────── */}
        <Section label="ACCOUNT">
          <Row
            icon={<User size={22} color={C.black} strokeWidth={2} />}
            title="Personal Information"
            subtitle="Name, email, phone"
            onPress={() => {}}
          />
          <Row
            icon={<Settings size={22} color={C.black} strokeWidth={2} />}
            title="Preferences"
            subtitle="Language, notifications"
            onPress={() => {}}
            isLast
          />
        </Section>

        {/* ── 4. Support section ───────────────────────────────────────── */}
        <Section label="SUPPORT">
          <Row
            icon={<HelpCircle size={22} color={C.black} strokeWidth={2} />}
            title="Help Center"
            subtitle="FAQs and guides"
            onPress={() => {}}
          />
          <Row
            icon={<FileText size={22} color={C.black} strokeWidth={2} />}
            title="Terms of Service"
            onPress={() => {}}
          />
          <Row
            icon={<Shield size={22} color={C.black} strokeWidth={2} />}
            title="Privacy Policy"
            onPress={() => {}}
            isLast
          />
        </Section>

        {/* ── 5. Sign Out button ───────────────────────────────────────── */}
        <Pressable onPress={() => {}}>
          {({ pressed }) => (
            <View style={[P.signOut, pressed && P.signOutPressed]}>
              <Text style={P.signOutText}>Sign Out</Text>
            </View>
          )}
        </Pressable>

        {/* ── 6. Footer ────────────────────────────────────────────────── */}
        <View style={P.footer}>
          <Text style={P.footerLine}>Vista v1.0.0</Text>
          <Text style={P.footerLine}>© 2026 Vista. All rights reserved.</Text>
        </View>

      </ScrollView>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────
const P = StyleSheet.create({

  screen: { flex: 1, backgroundColor: C.darkBg },
  body:   { flex: 1, backgroundColor: C.bg },
  bodyContent: { 
    paddingTop: 24,
    paddingHorizontal: 16,
  },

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

  // ── User card ───────────────────────────────────────────────────────────────
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 16,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userText: { 
    flex: 1, 
    flexShrink: 1, 
    gap: 3 
  },
  userName: {
    fontSize: 18,
    fontWeight: '700',
    color: C.black,
    letterSpacing: -0.3,
  },
  userSub: {
    fontSize: 14,
    color: C.silver,
    fontWeight: '400',
  },

  // ── Grouped card ────────────────────────────────────────────────────────────
  card: {
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },

  // ── Section ─────────────────────────────────────────────────────────────────
  section: {
    marginBottom: 24,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: C.silver,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    paddingHorizontal: 8,
    marginBottom: 8,
  },

  // ── Sign Out ─────────────────────────────────────────────────────────────────
  signOut: {
    backgroundColor: C.blue,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
  signOutPressed: { opacity: 0.82 },
  signOutText: {
    fontSize: 16,
    fontWeight: '700',
    color: C.white,
    letterSpacing: -0.2,
  },

  // ── Footer ──────────────────────────────────────────────────────────────────
  footer: {
    alignItems: 'center',
    gap: 4,
    paddingBottom: 8,
  },
  footerLine: {
    fontSize: 12,
    color: C.muted,
    fontWeight: '400',
  },
});
