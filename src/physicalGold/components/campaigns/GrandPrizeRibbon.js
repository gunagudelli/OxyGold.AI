import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, Line, LinearGradient, Path, Stop } from "react-native-svg";

// "GRAND PRIZE" ribbon for the rank 1 prize image: maroon satin band (vertical
// gradient) wrapped over the tile's left edge (dark fold behind it), notched
// tail, champagne-gold type. Place it inside a tile wrapper that does not
// clip (overflow visible); it hangs `fold` dp past the left edge.

const MAROON_TOP = "#8E1B1B";
const MAROON_MID = "#700F12";
const MAROON_BOTTOM = "#4E080C";
const MAROON_FOLD = "#330507";
const CHAMPAGNE = "#F1DDA4";

const SIZES = {
  md: { width: 92, height: 17, fold: 5, fontSize: 9, top: 3 }, // prize list tile (96dp)
  sm: { width: 84, height: 15, fold: 4, fontSize: 8, top: 4 }, // small tiles (80dp)
  lg: { width: 104, height: 19, fold: 5, fontSize: 10, top: 8 }, // winner popup prize (112–128dp)
};

function GrandPrizeRibbon({ size = "md", style }) {
  const d = SIZES[size] || SIZES.md;
  const id = `grandRibbon-${size}`;
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel="Grand prize"
      style={[styles.ribbon, { top: d.top, left: -d.fold, width: d.width, height: d.height + 4 }, style]}
    >
      <Svg width={d.width} height={d.height + 4} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={MAROON_TOP} />
            <Stop offset="0.5" stopColor={MAROON_MID} />
            <Stop offset="1" stopColor={MAROON_BOTTOM} />
          </LinearGradient>
        </Defs>
        <Path d={`M0 ${d.height} L${d.fold} ${d.height} L${d.fold} ${d.height + 4} Z`} fill={MAROON_FOLD} />
        <Path d={`M0 0 H${d.width} L${d.width - 6} ${d.height / 2} L${d.width} ${d.height} H0 Z`} fill={`url(#${id})`} />
        <Line x1={0} y1={1.6} x2={d.width - 1.2} y2={1.6} stroke={CHAMPAGNE} strokeOpacity={0.55} strokeWidth={0.8} />
        <Line x1={0} y1={d.height - 1.6} x2={d.width - 1.2} y2={d.height - 1.6} stroke={CHAMPAGNE} strokeOpacity={0.55} strokeWidth={0.8} />
      </Svg>
      {/* Fixed size: the band is drawn at a set width, so the phone's font
          scaling must not enlarge the label and cut it ("GRAND PRI…"). */}
      <Text
        numberOfLines={1}
        allowFontScaling={false}
        style={[styles.text, { left: d.fold + 3, right: 7, height: d.height, lineHeight: d.height, fontSize: d.fontSize }]}
      >
        GRAND PRIZE
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ribbon: {
    position: "absolute",
    shadowColor: "#000000",
    shadowOpacity: 0.18,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  text: {
    position: "absolute",
    top: 0,
    fontWeight: "700",
    letterSpacing: 0.5,
    textAlign: "center",
    color: CHAMPAGNE,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
});

export default memo(GrandPrizeRibbon);
