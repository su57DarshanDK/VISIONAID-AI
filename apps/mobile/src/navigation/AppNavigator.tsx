import React, { useCallback, useState } from 'react';
import { HomeScreen } from '../screens/HomeScreen';
import { SystemStatusScreen } from '../screens/SystemStatusScreen';
import { logger } from '../services/logging/logger';

export type AppRoute = 'Home' | 'SystemStatus';

export function AppNavigator(): React.ReactElement {
  const [route, setRoute] = useState<AppRoute>('Home');

  const navigateTo = useCallback((nextRoute: AppRoute) => {
    logger.info('AppNavigator', 'Navigating to route', { route: nextRoute });
    setRoute(nextRoute);
  }, []);

  if (route === 'SystemStatus') {
    return <SystemStatusScreen onBack={() => navigateTo('Home')} />;
  }

  return <HomeScreen onOpenSystemStatus={() => navigateTo('SystemStatus')} />;
}
