// Small, cheap animations for the campaign screen, built on React Native's Animated API
// (native driver where possible). All of them switch off when the phone's
// "Reduce motion" accessibility setting is on.
import React, { memo, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable } from "react-native";

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { reduceMotion = Boolean(v); }).catch(() => {});
AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => { reduceMotion = Boolean(v); });

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

// Fades and slides its children up once when mounted (or when `replayKey` changes).
// `scaleFrom` (e.g. 0.97) adds a gentle zoom-in for larger blocks.
// `play={false}` keeps it hidden until it turns true (used to reveal blocks as they scroll into view).
// skip: already shown once (e.g. a list rebuilt on the way back) — appears at
// once on mount instead of replaying the entrance; later replays still animate.
export const FadeInView = memo(function FadeInView({ delay = 0, distance = 14, scaleFrom = 1, duration = 420, play = true, replayKey, skip = false, style, children, ...rest }) {
  const progress = useRef(new Animated.Value(reduceMotion || skip ? 1 : 0)).current;
  const skipRef = useRef(skip);
  useEffect(() => {
    if (reduceMotion) { progress.setValue(1); return undefined; }
    if (skipRef.current) { skipRef.current = false; progress.setValue(1); return undefined; }
    progress.setValue(0);
    if (!play) return undefined;
    const anim = Animated.timing(progress, { toValue: 1, duration, delay, easing: EASE_OUT, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [replayKey, delay, duration, play, progress]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] });
  const transform = scaleFrom === 1
    ? [{ translateY }]
    : [{ translateY }, { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [scaleFrom, 1] }) }];
  return <Animated.View {...rest} style={[style, { opacity: progress, transform }]}>{children}</Animated.View>;
});

// A Pressable that gently shrinks while pressed.
// `containerStyle` sizes the touch area (e.g. alignSelf: "stretch"); `style` is the visual box.
export const PressableScale = memo(function PressableScale({ style, containerStyle, children, disabled, scaleTo = 0.96, ...rest }) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v) => {
    if (reduceMotion) return;
    Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: v === 1 ? 6 : 0 }).start();
  };
  return (
    <Pressable style={containerStyle} disabled={disabled} onPressIn={() => to(scaleTo)} onPressOut={() => to(1)} {...rest}>
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
});

// Steady "live" status dot (no pulsing ring).
export const PulseDot = memo(function PulseDot({ color, size = 6 }) {
  return <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
});

// Progress fill that grows to `percent` (0–100) inside a track of known width.
export const ProgressFill = memo(function ProgressFill({ percent, style }) {
  const [width, setWidth] = useState(0);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!width) return undefined;
    const target = (Math.max(0, Math.min(100, percent)) / 100) * width;
    if (reduceMotion) { anim.setValue(target); return undefined; }
    const a = Animated.timing(anim, { toValue: target, duration: 800, delay: 150, easing: EASE_OUT, useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [percent, width, anim]);
  return (
    <Animated.View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ position: "absolute", left: 0, top: 0, bottom: 0, right: 0 }}
      pointerEvents="none"
    >
      <Animated.View style={[style, { height: "100%", width: anim }]} />
    </Animated.View>
  );
});

// Rotates a child 0 → 180° when `open` flips (for chevrons).
export const Rotate = memo(function Rotate({ open, children }) {
  const v = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { v.setValue(open ? 1 : 0); return; }
    Animated.timing(v, { toValue: open ? 1 : 0, duration: 220, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [open, v]);
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });
  return <Animated.View style={{ transform: [{ rotate }] }}>{children}</Animated.View>;
});

export const isReduceMotion = () => reduceMotion;
