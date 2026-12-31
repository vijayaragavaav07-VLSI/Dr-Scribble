import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radii } from '@/theme';

export default function TabsLayout() {
  const { colors } = useAppTheme();
  const { strings } = useAppState();
  const insets = useSafeAreaInsets();
  const bottomInset = insets.bottom;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.tabActive,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: {
          backgroundColor: colors.tabBarBackground,
          borderTopColor: colors.tabBarBorder,
          borderTopWidth: 1,
          height: 64 + bottomInset,
          paddingBottom: Math.max(bottomInset, 8),
          paddingTop: 8,
        },
        tabBarItemStyle: {
          justifyContent: 'center',
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: strings.tabs.home,
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={22}
              color={typeof color === 'string' ? color : colors.tabActive}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: strings.tabs.library,
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'folder' : 'folder-outline'}
              size={22}
              color={typeof color === 'string' ? color : colors.tabActive}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: strings.tabs.scan,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '700',
            color: colors.primary,
            marginTop: 2,
          },
          tabBarIcon: () => (
            <View
              style={[
                styles.scanButton,
                {
                  backgroundColor: colors.primary,
                  borderColor: colors.tabBarBackground,
                },
              ]}>
              <Ionicons name="scan" size={20} color={colors.textOnPrimary} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="tools"
        options={{
          title: strings.tabs.tools,
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'grid' : 'grid-outline'}
              size={22}
              color={typeof color === 'string' ? color : colors.tabActive}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: strings.tabs.settings,
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'settings' : 'settings-outline'}
              size={22}
              color={typeof color === 'string' ? color : colors.tabActive}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  scanButton: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
});
