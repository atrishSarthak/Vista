import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export interface Step {
  label: string;
  done: boolean;
  active: boolean;
}

interface StepProgressProps {
  steps: Step[];
}

export function StepProgress({ steps }: StepProgressProps) {
  return (
    <View style={styles.container}>
      {steps.map((step, idx) => (
        <React.Fragment key={step.label}>
          <View style={styles.stepRow}>
            <View
              style={[
                styles.dot,
                step.done && styles.dotDone,
                step.active && styles.dotActive,
              ]}
            >
              {step.done ? (
                <Text style={styles.checkMark}>✓</Text>
              ) : step.active ? (
                <View style={styles.pulsingCore} />
              ) : null}
            </View>
            <Text
              style={[
                styles.label,
                step.done && styles.labelDone,
                step.active && styles.labelActive,
              ]}
            >
              {step.label}
            </Text>
          </View>
          {idx < steps.length - 1 && (
            <View style={[styles.connector, step.done && styles.connectorDone]} />
          )}
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 8,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#1E293B',
    borderWidth: 2,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: {
    backgroundColor: '#22C55E',
    borderColor: '#22C55E',
  },
  dotActive: {
    borderColor: '#38BDF8',
    backgroundColor: '#0F172A',
  },
  pulsingCore: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#38BDF8',
  },
  checkMark: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  label: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  labelDone: {
    color: '#22C55E',
  },
  labelActive: {
    color: '#F1F5F9',
    fontWeight: '600',
  },
  connector: {
    width: 2,
    height: 20,
    backgroundColor: '#334155',
    marginLeft: 13,
  },
  connectorDone: {
    backgroundColor: '#22C55E',
  },
});
