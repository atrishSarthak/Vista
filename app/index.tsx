/**
 * Root entry point — checks onboarding then redirects.
 * Never renders visible UI; just a router gate.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

export default function Index() {
  const [ready,     setReady]     = useState(false);
  const [onboarded, setOnboarded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('onboarding_complete').then((val) => {
      setOnboarded(!!val);
      setReady(true);
    });
  }, []);

  if (!ready) return <View style={{ flex: 1, backgroundColor: '#FFFFFF' }} />;

  return <Redirect href={onboarded ? '/(tabs)' : '/onboarding'} />;
}
