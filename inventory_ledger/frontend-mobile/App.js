import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { PaperProvider, Appbar, MD3LightTheme, Icon } from 'react-native-paper';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AppProvider, useApp } from './src/context/AppContext';
import { ToastProvider } from './src/context/ToastProvider';
import useBreakpoint from './src/hooks/useBreakpoint';
import Login from './src/screens/Login';
import Dashboard from './src/screens/Dashboard';
import ManageCategories from './src/screens/ManageCategories';
import ManageProducts from './src/screens/ManageProducts';
import StockIn from './src/screens/StockIn';
import StockOut from './src/screens/StockOut';
import Reports from './src/screens/Reports';

const theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#171717',
  },
};

const Stack = createNativeStackNavigator();

// Only these show up in the persistent sidebar. Manage Products / Manage
// Categories are drill-ins reached from the Dashboard's stat cards (or the
// quick-add flow in Stock In) rather than permanent tabs.
const SIDEBAR_TABS = [
  { route: 'Dashboard', label: 'Dashboard', icon: 'view-dashboard-outline' },
  { route: 'StockIn', label: 'Stock-In', icon: 'tray-arrow-down' },
  { route: 'StockOut', label: 'Stock-Out', icon: 'tray-arrow-up' },
  { route: 'Reports', label: 'Ledger / Reports', icon: 'file-chart-outline' },
];

const linking = {
  prefixes: [],
  config: {
    screens: {
      Dashboard: 'dashboard',
      StockIn: 'stock-in',
      StockOut: 'stock-out',
      Reports: 'reports',
      ManageProducts: 'products',
      ManageCategories: 'categories',
    },
  },
};

// Sidebar lives outside the Stack.Navigator tree (it's persistent chrome, not
// a screen), so it can't use useNavigation()/useNavigationState() — those only
// work inside a Navigator. It drives navigation through a ref instead.
function Sidebar({ navigationRef, activeRoute, collapsed }) {
  return (
    <View style={[styles.sidebar, collapsed && styles.sidebarCollapsed]}>
      <View style={[styles.navGroup, collapsed && styles.navGroupCollapsed]}>
        {SIDEBAR_TABS.map((t) => {
          const active = activeRoute === t.route;
          return (
            <TouchableOpacity
              key={t.route}
              onPress={() => navigationRef.current?.navigate(t.route)}
              style={[styles.navItem, collapsed && styles.navItemCollapsed, active && styles.navItemActive]}
            >
              <Icon source={t.icon} size={20} color={active ? '#ffffff' : '#404040'} />
              {!collapsed && (
                <Text style={[styles.navText, active && styles.navTextActive]}>{t.label}</Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function RootStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName="Dashboard">
      <Stack.Screen name="Dashboard" component={Dashboard} />
      <Stack.Screen name="StockIn" component={StockIn} />
      <Stack.Screen name="StockOut" component={StockOut} />
      <Stack.Screen name="Reports" component={Reports} />
      <Stack.Screen name="ManageProducts" component={ManageProducts} />
      <Stack.Screen name="ManageCategories" component={ManageCategories} />
    </Stack.Navigator>
  );
}

function AuthenticatedShell() {
  const { username, logout } = useApp();
  const { isLg, isSm } = useBreakpoint();
  const navigationRef = useNavigationContainerRef();
  const [activeRoute, setActiveRoute] = useState('Dashboard');
  const syncActiveRoute = () => setActiveRoute(navigationRef.getCurrentRoute()?.name);

  // null = follow the breakpoint (expanded on lg, icon rail below); a manual
  // toggle from the hamburger overrides it until the next toggle.
  const [sidebarPref, setSidebarPref] = useState(null);
  const collapsed = sidebarPref === null ? !isLg : sidebarPref;

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      onReady={syncActiveRoute}
      onStateChange={syncActiveRoute}
    >
      <View style={styles.appContainer}>
        <Appbar.Header style={styles.topNavbar} elevated>
          <Appbar.Action icon="menu" onPress={() => setSidebarPref(!collapsed)} />
          <Appbar.Content
            title={isSm ? 'Inventory' : 'Simple Inventory Ledger'}
            titleStyle={styles.navTitle}
          />
          {!isSm && <Text style={styles.footerUser}>{username}</Text>}
          <Appbar.Action icon="logout" onPress={logout} />
        </Appbar.Header>

        <View style={styles.bodyRow}>
          <Sidebar navigationRef={navigationRef} activeRoute={activeRoute} collapsed={collapsed} />
          <View style={styles.mainContent}>
            <RootStack />
          </View>
        </View>
      </View>
    </NavigationContainer>
  );
}

function Root() {
  const { token, restoring } = useApp();

  if (restoring) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#171717" />
      </View>
    );
  }

  if (!token) {
    return <Login />;
  }

  return <AuthenticatedShell />;
}

export default function App() {
  // AppProvider must wrap PaperProvider, not the other way around: Paper's
  // <Portal> (used by SearchableSelect's dropdown and the quick-add modals)
  // re-parents its content up near PaperProvider's own tree, so any context
  // Portal content needs (useApp()) has to be declared above PaperProvider.
  return (
    <AppProvider>
      <PaperProvider theme={theme}>
        <ToastProvider>
          <Root />
        </ToastProvider>
      </PaperProvider>
    </AppProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  appContainer: { flex: 1, flexDirection: 'column', backgroundColor: '#ffffff' },
  topNavbar: { backgroundColor: '#ffffff', borderBottomWidth: 1, borderColor: '#e0e0e0' },
  navTitle: { fontSize: 18, fontWeight: '600', color: '#262626' },
  footerUser: { fontSize: 13, fontWeight: '600', color: '#404040', marginRight: 4 },
  bodyRow: { flex: 1, flexDirection: 'row' },
  sidebar: { width: 220, backgroundColor: '#f8f9fa', borderRightWidth: 1, borderColor: '#e0e0e0', paddingTop: 20 },
  sidebarCollapsed: { width: 64 },
  navGroup: { paddingHorizontal: 12, gap: 4 },
  navGroupCollapsed: { paddingHorizontal: 8 },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 6 },
  navItemCollapsed: { justifyContent: 'center', paddingHorizontal: 0 },
  navItemActive: { backgroundColor: '#262626' },
  navText: { fontSize: 14, color: '#404040' },
  navTextActive: { color: '#ffffff', fontWeight: '600' },
  mainContent: { flex: 1, backgroundColor: '#ffffff' },
});
