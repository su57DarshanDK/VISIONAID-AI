import React, { useEffect } from 'react';
import { SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppNavigator } from './navigation/AppNavigator';
import { ENV_CONFIG } from './config/env';
import { logger } from './services/logging/logger';

export function App(): React.ReactElement {
  useEffect(() => {
    logger.info('App', 'VISIONAID AI Phase 0 shell mounted', {
      environment: ENV_CONFIG.environment,
      defaultLanguage: ENV_CONFIG.defaultLanguage,
    });
  }, []);

  return (
    <ErrorBoundary>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundColor="#0B1220" />
        <AppNavigator />
      </SafeAreaView>
    </ErrorBoundary>
  );
}

export default App;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0B1220',
  },
});
