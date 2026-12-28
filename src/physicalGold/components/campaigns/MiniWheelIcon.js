import React, { memo } from "react";
import Svg, { Circle, G, Path } from "react-native-svg";

// A small static Lucky Draw wheel for headings: the same emerald slices and
// gold rim / hub as the live wheel (LuckyDrawWheel), so the two always match.
const SLICES = 8;
const C = 50; // centre in a 100×100 view box
const R = 40; // slice radius (inside the rim)

const point = (deg, r) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
};
const slicePath = (i) => {
  const a0 = (i * 360) / SLICES;
  const a1 = ((i + 1) * 360) / SLICES;
  return `M ${C} ${C} L ${point(a0, R)} A ${R} ${R} 0 0 1 ${point(a1, R)} Z`;
};

function MiniWheelIcon({ size = 28 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* gold rim */}
      <Circle cx={C} cy={C} r={47} fill="#C9A227" />
      <Circle cx={C} cy={C} r={44} fill="#8A6A12" />
      <G>
        {Array.from({ length: SLICES }, (_, i) => (
          <Path key={i} d={slicePath(i)} fill={i % 2 ? "#206447" : "#104A32"} stroke="#E8C766" strokeWidth={1.2} />
        ))}
      </G>
      {/* hub */}
      <Circle cx={C} cy={C} r={11} fill="#E8C766" stroke="#8A6A12" strokeWidth={2} />
      <Circle cx={C} cy={C} r={5} fill="#104A32" />
      {/* pointer at 12 o'clock */}
      <Path d="M 50 14 L 43 1 L 57 1 Z" fill="#E8C766" stroke="#8A6A12" strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}

export default memo(MiniWheelIcon);
