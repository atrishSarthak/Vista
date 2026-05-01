import '../global.css';

import { ConvexProvider } from 'convex/react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { convexClient } from '../lib/convex';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ConvexProvider client={convexClient}>
        <SafeAreaProvider>
          <StatusBar style="auto" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: '#FFFFFF' },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="index"      options={{ contentStyle: { backgroundColor: '#FFFFFF' } }} />
            <Stack.Screen name="(tabs)"     options={{ contentStyle: { backgroundColor: '#FFFFFF' } }} />
            <Stack.Screen name="onboarding" options={{ animation: 'fade', contentStyle: { backgroundColor: '#FFFFFF' } }} />
            <Stack.Screen name="capture"    options={{ contentStyle: { backgroundColor: '#0F172A' } }} />
            <Stack.Screen name="result"     options={{ contentStyle: { backgroundColor: '#0F172A' } }} />
          </Stack>
        </SafeAreaProvider>
      </ConvexProvider>
    </GestureHandlerRootView>
  );
}
