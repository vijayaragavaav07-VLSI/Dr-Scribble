import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useReduceMotion } from '@/components/ui/Motion';
import { Typography } from '@/theme';

export function LaunchSplashScreen() {
  const reduceMotion = useReduceMotion();
  const [logoOpacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [logoScale] = useState(() => new Animated.Value(reduceMotion ? 1 : 0.94));
  const [titleOpacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [subtitleOpacity] = useState(
    () => new Animated.Value(reduceMotion ? 1 : 0)
  );
  const [barTranslate] = useState(() => new Animated.Value(-52));

  useEffect(() => {
    if (reduceMotion) {
      logoOpacity.setValue(1);
      logoScale.setValue(1);
      titleOpacity.setValue(1);
      subtitleOpacity.setValue(1);
      barTranslate.setValue(0);
      return;
    }

    const entrance = Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 8,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.timing(titleOpacity, {
        toValue: 1,
        duration: 260,
        delay: 70,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(subtitleOpacity, {
        toValue: 1,
        duration: 280,
        delay: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    const barLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(barTranslate, {
          toValue: 92,
          duration: 1000,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(barTranslate, {
          toValue: -52,
          duration: 1000,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ])
    );

    entrance.start();
    barLoop.start();

    return () => {
      entrance.stop();
      barLoop.stop();
    };
  }, [
    reduceMotion,
    logoOpacity,
    logoScale,
    titleOpacity,
    subtitleOpacity,
    barTranslate,
  ]);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Image
        source={require('../../../assets/images/splash-gradient.png')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
      />

      <SafeAreaView style={styles.safeArea}>
        {/* Slightly above vertical center composition */}
        <View style={styles.topSpacer} />

        <View style={styles.brandingGroup}>
          <Animated.View
            style={[
              styles.logoWrap,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}>
            <Image
              source={require('../../../assets/images/splash-icon.png')}
              style={styles.logo}
              contentFit="contain"
            />
          </Animated.View>

          <Animated.Text style={[styles.title, { opacity: titleOpacity }]}>
            MamoriRx AI
          </Animated.Text>

          <Animated.Text
            style={[styles.subtitle, { opacity: subtitleOpacity }]}>
            Smart Healthcare & Emergency System
          </Animated.Text>

          <View style={styles.progressTrack}>
            <Animated.View
              style={[
                styles.progressThumb,
                {
                  transform: [{ translateX: barTranslate }],
                },
              ]}>
              <View style={styles.progressThumbLead} />
            </Animated.View>
          </View>
        </View>

        <View style={styles.bottomSpacer} />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#08172A',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: 28,
  },
  topSpacer: {
    flex: 0.85,
  },
  brandingGroup: {
    alignItems: 'center',
  },
  bottomSpacer: {
    flex: 1.15,
  },
  logoWrap: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  logo: {
    width: 108,
    height: 108,
  },
  title: {
    ...Typography.display,
    color: '#F8FAFC',
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.caption,
    color: '#B0BECF',
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
  },
  progressTrack: {
    marginTop: 28,
    width: 136,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(248, 250, 252, 0.12)',
    overflow: 'hidden',
  },
  progressThumb: {
    width: 52,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#14B8A6',
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  progressThumbLead: {
    width: 22,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#2DD4BF',
  },
});
