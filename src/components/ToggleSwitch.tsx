import { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import type { ViewProps } from "react-native";

import { useTheme } from "@/theme";

type Props = {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
  testID: string;
};

const TRACK_WIDTH = 51;
const TRACK_HEIGHT = 31;
const THUMB = 27;
const INSET = 2;
// The iOS thumb's soft shadow: tokens.md defines no shadow, so the values live with the switch.
// eslint-disable-next-line no-restricted-syntax -- shadow values, no token exists
const SHADOW = { opacity: 0.25, radius: 3, offset: { width: 0, height: 2 }, elevation: 2 };
const TRAVEL = TRACK_WIDTH - THUMB - 2 * INSET;

// react-native-web props that React Native's types do not declare.
type WebProps = {
  tabIndex?: number;
  onClick?: () => void;
  onKeyDown?: (event: { key: string; preventDefault?: () => void }) => void;
  "aria-checked"?: boolean;
  "aria-disabled"?: boolean;
};

/** iOS-style switch drawn by the app, identical on every platform (task 05b-09). */
export function ToggleSwitch({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
  testID,
}: Props) {
  const { colors, sizes, radii, motion, scheme } = useTheme();
  const offTrack = scheme === "light" ? colors.outline : colors.surfaceContainerHighest;
  const [position] = useState(() => new Animated.Value(value ? 1 : 0));
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled?.()
      ?.then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      position.setValue(value ? 1 : 0);
      return;
    }
    Animated.timing(position, {
      toValue: value ? 1 : 0,
      duration: motion.stateChange.duration,
      easing: Easing.out(Easing.ease),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [value, reduceMotion, position, motion.stateChange.duration]);

  const styles = StyleSheet.create({
    target: {
      width: Math.max(TRACK_WIDTH, sizes.touchTarget),
      height: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      opacity: disabled ? 0.38 : 1,
    },
    webCursor: { cursor: disabled ? "default" : "pointer" } as object,
    track: {
      width: TRACK_WIDTH,
      height: TRACK_HEIGHT,
      borderRadius: radii.full,
      backgroundColor: value ? colors.primary : offTrack,
      justifyContent: "center",
    },
    thumb: {
      position: "absolute",
      left: INSET,
      width: THUMB,
      height: THUMB,
      borderRadius: radii.full,
      backgroundColor: value ? colors.onPrimary : colors.onPrimaryContainer,
      shadowColor: colors.onBackground,
      shadowOpacity: SHADOW.opacity,
      shadowRadius: SHADOW.radius,
      shadowOffset: SHADOW.offset,
      elevation: SHADOW.elevation,
    },
  });

  const toggle = () => {
    if (!disabled) onValueChange(!value);
  };

  const content = (
    <>
      <Animated.View testID={`${testID}-track`} style={styles.track}>
        <Animated.View
          testID={`${testID}-thumb`}
          style={[
            styles.thumb,
            {
              transform: [
                {
                  translateX: position.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, TRAVEL],
                  }),
                },
              ],
            },
          ]}
        />
      </Animated.View>
    </>
  );

  if (Platform.OS === "web") {
    // A View, not a Pressable: React Native's Pressable (Jest) drops `aria-checked`, and
    // react-native-web does not turn `accessibilityState` into ARIA (testing-traps).
    const webProps: WebProps = {
      tabIndex: disabled ? -1 : 0,
      onClick: toggle,
      onKeyDown: (event) => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault?.();
          toggle();
        }
      },
      "aria-checked": value,
      "aria-disabled": disabled,
    };
    return (
      <View
        testID={testID}
        accessible
        role="switch"
        aria-label={accessibilityLabel}
        style={[styles.target, styles.webCursor]}
        {...(webProps as unknown as ViewProps)}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={toggle}
      style={styles.target}
    >
      {content}
    </Pressable>
  );
}
