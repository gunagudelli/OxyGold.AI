import React, { memo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

// A soft, static gold glow behind the Home Lucky Draw section. Drawn once
// (no animation), never takes touches; the section itself is unchanged.
function LuckyDrawGlow() {
  return (
    <View pointerEvents="none" style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="ldGlow" cx="50%" cy="48%" rx="62%" ry="52%" fx="50%" fy="48%">
            <Stop offset="0" stopColor="#F3C766" stopOpacity={0.42} />
            <Stop offset="0.55" stopColor="#F6D58E" stopOpacity={0.2} />
            <Stop offset="1" stopColor="#F8E3B4" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#ldGlow)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  // Reaches a little past the section so the glow fades out around it.
  wrap: { position: "absolute", left: 0, right: 0, top: -6, bottom: -18 },
});

export default memo(LuckyDrawGlow);
