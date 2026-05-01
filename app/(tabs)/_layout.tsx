/**
 * Vista — Bottom Tab Navigation
 *
 * Design: Premium black floating dock with rounded corners
 * Brand: Vista_Brand_Kit.md
 *
 * Colors:
 *  - Dock BG    : #000000 (Void Black)
 *  - Active     : #0099FF (Framer Blue)
 *  - Inactive   : #FFFFFF (White)
 *
 * Tabs: Home | Camera | History | Profile
 *
 * Implementation: Custom tabBar component for pixel-perfect layout control.
 * Using tabBarBackground was unreliable — React Navigation makes the tab bar
 * container transparent when it is provided, causing pill/icon misalignment.
 * A custom tabBar component owns everything: wrapper, pill, icons, safe area.
 */

import { Tabs } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Home, Camera, Clock, User } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

// ─── Vista brand tokens ────────────────────────────────────────────────────────
const C = {
  black:    '#000000',
  white:    '#FFFFFF',
  blue:     '#0099FF',
  screenBg: '#FAFAFA', // Off-white — blocks scroll content bleed
};

// ─── Icon map (route name → Lucide component) ─────────────────────────────────
const ICON_MAP = {
  index:   Home,
  camera:  Camera,
  history: Clock,
  profile: User,
} as const;

// ─── Custom Tab Bar ────────────────────────────────────────────────────────────
//
// Structure:
//   <wrapper>           ← full-width, off-white, anchored to screen bottom
//     <pill>            ← black rounded rect, centered in wrapper
//       <tabItem> × 4  ← flex-1, icons centered
//     </pill>
//   </wrapper>
//
// The wrapper's paddingBottom = insets.bottom ensures the pill floats 12px
// above the home indicator / screen edge on all devices.

function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrapper, { paddingBottom: insets.bottom > 0 ? insets.bottom : 16 }]}>
      <View style={styles.pill}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const Icon =
            ICON_MAP[route.name as keyof typeof ICON_MAP] ?? Home;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          const onLongPress = () => {
            navigation.emit({ type: 'tabLongPress', target: route.key });
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={onLongPress}
              style={styles.tabItem}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={
                descriptors[route.key].options.tabBarAccessibilityLabel
              }
            >
              <Icon
                size={isFocused ? 28 : 24}
                color={isFocused ? C.blue : C.white}
                strokeWidth={isFocused ? 2.5 : 2}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ─── Tab Layout ───────────────────────────────────────────────────────────────

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      sceneContainerStyle={{ backgroundColor: C.screenBg }}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index"   options={{ title: 'Home' }} />
      <Tabs.Screen name="camera"  options={{ title: 'Camera' }} />
      <Tabs.Screen name="history" options={{ title: 'History' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const PILL_HEIGHT = 72; // px — comfortable icon target size

const styles = StyleSheet.create({
  // Full-width off-white dock area anchored to the screen bottom.
  // Covers the full width including the pill's side gutters so scroll
  // content cannot bleed through around the edges of the black pill.
  wrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: C.screenBg,
    paddingTop: 0,     // Strictly covers area behind pill only, no overlap above
    paddingHorizontal: 16,
    zIndex: 3,
  },

  // Black floating pill — icons live inside, perfectly centered.
  pill: {
    height: PILL_HEIGHT,
    backgroundColor: C.black,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    // Subtle upward shadow for depth without glare
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: -3 },
    shadowRadius: 10,
    elevation: 8,
  },

  // Each tab item: equal width, full height, icon centered
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
