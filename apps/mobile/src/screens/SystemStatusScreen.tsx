import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PHASE0_SUBSYSTEM_STATUS } from '@visionaid/shared-contracts';

interface SystemStatusScreenProps {
  readonly onBack: () => void;
}

export function SystemStatusScreen({ onBack }: SystemStatusScreenProps): React.ReactElement {
  return (
    <ScrollView
      contentContainerStyle={styles.container}
      accessible={false}
      accessibilityLabel="Subsystem Readiness Screen"
    >
      <Text style={styles.title} accessibilityRole="header">
        Subsystem Readiness
      </Text>
      <Text style={styles.subtitle}>
        Honest Phase 0 capability status. Unimplemented modules are scheduled for Phase 1+.
      </Text>

      {PHASE0_SUBSYSTEM_STATUS.map((item) => (
        <View
          key={item.id}
          style={styles.card}
          accessible
          accessibilityLabel={`${item.label}: ${item.status}. ${item.note}`}
        >
          <Text style={styles.itemTitle}>{item.label}</Text>
          <Text style={item.status === 'ready' ? styles.statusReady : styles.statusPending}>
            {item.status === 'ready' ? 'READY (PHASE 0)' : 'NOT IMPLEMENTED'}
          </Text>
          <Text style={styles.itemNote}>{item.note}</Text>
        </View>
      ))}

      <Pressable
        style={styles.backButton}
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel="Back to home screen"
        accessibilityHint="Returns to the VISIONAID AI home screen"
      >
        <Text style={styles.backButtonText}>Back to Home</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 20,
    backgroundColor: '#0B1220',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: '#CBD5E1',
    marginBottom: 18,
  },
  card: {
    backgroundColor: '#162033',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#24324D',
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F8FAFC',
    marginBottom: 4,
  },
  statusReady: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4ADE80',
    marginBottom: 6,
  },
  statusPending: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FBBF24',
    marginBottom: 6,
  },
  itemNote: {
    fontSize: 14,
    color: '#CBD5E1',
  },
  backButton: {
    minHeight: 52,
    marginTop: 12,
    backgroundColor: '#1E293B',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#475569',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
