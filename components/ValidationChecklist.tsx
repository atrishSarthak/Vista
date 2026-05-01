import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ValidationChecks } from '../types';

interface ValidationChecklistProps {
  checks: ValidationChecks;
}

const CHECK_LABELS: Record<keyof ValidationChecks, string> = {
  face_detected: 'Face detected',
  single_face: 'Single face only',
  blur: 'Image sharpness',
  lighting: 'Lighting',
  face_size: 'Face size',
  face_centered: 'Face centred',
  head_tilt: 'Head straight',
  eyes_open: 'Eyes open',
};

export function ValidationChecklist({ checks }: ValidationChecklistProps) {
  const entries = Object.entries(checks) as [keyof ValidationChecks, { pass: boolean; message: string | null }][];

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Validation Checks</Text>
      <ScrollView scrollEnabled={false}>
        {entries.map(([key, result]) => (
          <View key={key} style={styles.row}>
            <View style={[styles.icon, result.pass ? styles.iconPass : styles.iconFail]}>
              <Text style={styles.iconText}>{result.pass ? '✓' : '✕'}</Text>
            </View>
            <View style={styles.textGroup}>
              <Text style={[styles.checkLabel, !result.pass && styles.checkLabelFail]}>
                {CHECK_LABELS[key]}
              </Text>
              {!result.pass && result.message && (
                <Text style={styles.errorMsg}>{result.message}</Text>
              )}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 12,
  },
  icon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  iconPass: {
    backgroundColor: '#14532D',
  },
  iconFail: {
    backgroundColor: '#450A0A',
  },
  iconText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#fff',
  },
  textGroup: {
    flex: 1,
  },
  checkLabel: {
    fontSize: 14,
    color: '#CBD5E1',
    fontWeight: '500',
  },
  checkLabelFail: {
    color: '#F87171',
  },
  errorMsg: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
    lineHeight: 17,
  },
});
