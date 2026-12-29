import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useReduceMotion } from '@/components/ui/Motion';
import { Typography } from '@/theme';

interface FloatingAiGreetingBubbleProps {
  visible: boolean;
  bottomOffset: number;
  displayName?: string | null;
  onDismiss: () => void;
  onPress: () => void;
}

export function FloatingAiGreetingBubble({
  visible,
  bottomOffset,
  displayName,
  onDismiss,
  onPress,
}: FloatingAiGreetingBubbleProps) {
  const reduceMotion = useReduceMotion();
  const [rendered, setRendered] = useState(visible);

  if (visible && !rendered) {
    setRendered(true);
  }

  const [containerOpacity] = useState(() => new Animated.Value(0));
  const [containerScale] = useState(() => new Animated.Value(0.92));
  const [containerY] = useState(() => new Animated.Value(10));
  const [robotFloat] = useState(() => new Animated.Value(0));
  const [robotWave] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) {
      if (!rendered) return;
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: reduceMotion ? 0 : 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setRendered(false);
      });
      return;
    }

    if (reduceMotion) {
      containerOpacity.setValue(1);
      containerScale.setValue(1);
      containerY.setValue(0);
      return;
    }

    const entrance = Animated.parallel([
      Animated.timing(containerOpacity, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(containerScale, {
        toValue: 1,
        friction: 7,
        tension: 70,
        useNativeDriver: true,
      }),
      Animated.timing(containerY, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(robotFloat, {
          toValue: -4,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(robotFloat, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const waveLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(robotWave, {
          toValue: 1,
          duration: 420,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(robotWave, {
          toValue: -1,
          duration: 420,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(robotWave, {
          toValue: 0,
          duration: 380,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.delay(700),
      ])
    );

    entrance.start();
    floatLoop.start();
    waveLoop.start();

    return () => {
      entrance.stop();
      floatLoop.stop();
      waveLoop.stop();
    };
  }, [
    visible,
    rendered,
    reduceMotion,
    containerOpacity,
    containerScale,
    containerY,
    robotFloat,
    robotWave,
  ]);

  if (!rendered) {
    return null;
  }

  const waveRotate = robotWave.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-3deg', '0deg', '4deg'],
  });

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: bottomOffset,
          opacity: containerOpacity,
          transform: [
            { translateY: containerY },
            { scale: containerScale },
          ],
        },
      ]}>
      <Pressable
        onPress={() => {
          onDismiss();
          onPress();
        }}
        accessibilityLabel="AI Medicine Assistant greeting"
        style={styles.touchArea}>
        {/* Decorative 3 teal rays at top-right of bubble */}
        <View pointerEvents="none" style={styles.raysWrap}>
          <View style={[styles.ray, styles.rayLeft]} />
          <View style={[styles.ray, styles.rayMid]} />
          <View style={[styles.ray, styles.rayRight]} />
        </View>

        {/* Compact horizontal speech bubble */}
        <View style={styles.bubble}>
          {/* Cute inline robot head icon */}
          <Animated.View
            style={[
              styles.robotIconWrap,
              {
                transform: [
                  { translateY: robotFloat },
                  { rotate: waveRotate },
                ],
              },
            ]}>
            <View style={styles.antennaTip} />
            <View style={styles.antennaStem} />
            <View style={styles.robotHeadRow}>
              <View style={styles.robotEar} />
              <View style={styles.robotHead}>
                <View style={styles.robotVisor}>
                  <View style={styles.robotEyesRow}>
                    <View style={styles.robotEye} />
                    <View style={styles.robotEye} />
                  </View>
                  <View style={styles.robotSmile} />
                </View>
              </View>
              <View style={styles.robotEar} />
            </View>
          </Animated.View>

          <View style={styles.textCol}>
            <Text style={styles.linePrimary}>Hi! 👋</Text>
            <Text style={styles.lineSecondary}>
              I&apos;m here to help you!
            </Text>
          </View>
        </View>

        {/* Speech bubble pointer pointing down toward AI FAB */}
        <View style={styles.pointerWrap}>
          <View style={styles.pointerOuter} />
          <View style={styles.pointerInner} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    right: 16,
    zIndex: 49,
    alignItems: 'flex-end',
  },
  touchArea: {
    alignItems: 'flex-end',
  },
  raysWrap: {
    position: 'absolute',
    top: -12,
    right: -6,
    width: 24,
    height: 20,
    zIndex: 3,
  },
  ray: {
    position: 'absolute',
    width: 2.5,
    borderRadius: 2,
    backgroundColor: '#14B8A6',
  },
  rayLeft: {
    height: 9,
    left: 2,
    top: 1,
    transform: [{ rotate: '-28deg' }],
  },
  rayMid: {
    height: 11,
    left: 10,
    top: 0,
    transform: [{ rotate: '8deg' }],
  },
  rayRight: {
    height: 9,
    left: 17,
    top: 5,
    transform: [{ rotate: '45deg' }],
  },
  bubble: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#5EEAD4',
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10,
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
    elevation: 6,
  },
  robotIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  antennaTip: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#2DD4BF',
  },
  antennaStem: {
    width: 2,
    height: 3,
    backgroundColor: '#14B8A6',
  },
  robotHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  robotEar: {
    width: 3,
    height: 10,
    borderRadius: 1.5,
    backgroundColor: '#14B8A6',
  },
  robotHead: {
    width: 34,
    height: 25,
    borderRadius: 9,
    backgroundColor: '#5EEAD4',
    borderWidth: 1.5,
    borderColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
  },
  robotVisor: {
    width: '100%',
    height: '100%',
    borderRadius: 6,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  robotEyesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  robotEye: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    backgroundColor: '#38BDF8',
  },
  robotSmile: {
    width: 8,
    height: 3,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    borderBottomWidth: 1.5,
    borderColor: '#38BDF8',
  },
  textCol: {
    justifyContent: 'center',
  },
  linePrimary: {
    ...Typography.bodyMedium,
    color: '#0F172A',
    fontWeight: '700',
    fontSize: 14,
    lineHeight: 18,
  },
  lineSecondary: {
    ...Typography.caption,
    color: '#0F766E',
    fontSize: 12.5,
    lineHeight: 16,
    marginTop: 1,
  },
  pointerWrap: {
    marginRight: 22,
    marginTop: -1,
    width: 16,
    height: 10,
    alignItems: 'center',
  },
  pointerOuter: {
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#5EEAD4',
  },
  pointerInner: {
    position: 'absolute',
    top: -1,
    width: 0,
    height: 0,
    borderLeftWidth: 6.5,
    borderRightWidth: 6.5,
    borderTopWidth: 8.5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FFFFFF',
  },
});
