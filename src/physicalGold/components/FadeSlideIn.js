import React, { useEffect, useRef } from "react";
import { Animated } from "react-native";

// Keep the content visible while the native screen transition plays.
const FadeSlideIn = ({ children, style, delay = 0, distance = 5, duration = 160 }) => {
  const opacity = useRef(new Animated.Value(0.9)).current;
  const translateY = useRef(new Animated.Value(distance)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        delay,
        useNativeDriver: true,
        isInteraction: false,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration,
        delay,
        useNativeDriver: true,
        isInteraction: false,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, []);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
};

export default FadeSlideIn;
