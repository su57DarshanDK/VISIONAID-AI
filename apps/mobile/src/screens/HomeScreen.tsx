import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PROJECT_METADATA, SUPPORTED_LANGUAGES } from '@visionaid/shared-contracts';
import { ENV_CONFIG } from '../config/env';

interface HomeScreenProps {
  readonly onOpenSystemStatus: () => void;
}

export function HomeScreen({ onOpenSystemStatus }: HomeScreenProps): React.ReactElement {
  return (
    <ScrollView
      contentContainerStyle={styles.container}
      accessible={false}
      accessibilityLabel="VISIONAID AI Home Screen"
    >
      <View style={styles.headerBlock}>
        <Text style={styles.badge} accessibilityRole="text">
          {PROJECT_METADATA.phaseLabel}
        </Text>
        <Text style={styles.title} accessibilityRole="header">
          {PROJECT_METADATA.name}
        </Text>
        <Text style={styles.description}>{PROJECT_METADATA.description}</Text>
      </View>

      <View
        style={styles.card}
        accessible
        accessibilityLabel={`Development status: ${PROJECT_METADATA.phaseLabel}. Environment: ${ENV_CONFIG.environment}. Offline-first mode enabled.`}
      >
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Development Status
        </Text>
        <Text style={styles.bodyText}>
          Phase 0 foundation is active. Camera capture, object detection, depth estimation, and
          multilingual speech synthesis are not yet implemented.
        </Text>
        <Text style={styles.metaText}>
          Environment: {ENV_CONFIG.environment} | Offline-First: Yes
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Supported Languages
        </Text>
        {SUPPORTED_LANGUAGES.map((language) => (
          <View
            key={language.code}
            style={styles.languageRow}
            accessible
            accessibilityLabel={`${language.englishName} (${language.nativeName}), status ${language.phase0Status}`}
          >
            <Text style={styles.languageName}>
              {language.englishName} ({language.nativeName})
            </Text>
            <Text style={styles.languageStatus}>{language.phase0Status}</Text>
          </View>
        ))}
      </View>

      <View
        style={styles.safetyCard}
        accessible
        accessibilityRole="alert"
        accessibilityLabel={`Safety notice: ${PROJECT_METADATA.safetyNotice}`}
      >
        <Text style={styles.safetyTitle} accessibilityRole="header">
          Safety Notice
        </Text>
        <Text style={styles.safetyText}>{PROJECT_METADATA.safetyNotice}</Text>
      </View>

      <Pressable
        style={styles.primaryButton}
        onPress={onOpenSystemStatus}
        accessibilityRole="button"
        accessibilityLabel="View subsystem readiness status"
        accessibilityHint="Opens the Phase 0 subsystem status screen"
      >
        <Text style={styles.primaryButtonText}>View Subsystem Readiness</Text>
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
  headerBlock: {
    marginBottom: 20,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#1E3A8A',
    color: '#DBEAFE',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    marginBottom: 10,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  description: {
    fontSize: 16,
    lineHeight: 24,
    color: '#CBD5E1',
  },
  card: {
    backgroundColor: '#162033',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#24324D',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#F8FAFC',
    marginBottom: 10,
  },
  bodyText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#CBD5E1',
    marginBottom: 8,
  },
  metaText: {
    fontSize: 13,
    color: '#94A3B8',
    fontWeight: '600',
  },
  languageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#24324D',
  },
  languageName: {
    fontSize: 15,
    color: '#F8FAFC',
    fontWeight: '600',
  },
  languageStatus: {
    fontSize: 13,
    color: '#93C5FD',
    fontWeight: '600',
  },
  safetyCard: {
    backgroundColor: '#271D0B',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#92400E',
  },
  safetyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FDE68A',
    marginBottom: 6,
  },
  safetyText: {
    fontSize: 14,
    lineHeight: 21,
    color: '#FEF3C7',
  },
  primaryButton: {
    minHeight: 52,
    backgroundColor: '#2563EB',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
