import React, { memo, useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Image, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop, Text as SvgText } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { winnerDisplayName } from "./campaignUi";
import { playLuckySound } from "./luckySound";

// Live lucky-draw wheel, same rules as the web (LuckyDrawWheel.tsx): the
// winner the server published plus up to 7 masked participants, padded to 6
// slices; the wheel always stops on the published winner. Display only:
// nothing is picked on the phone.
//
// Look: deep-emerald slices with fine gold dividers, a metallic gold rim with
// silver/gold studs, a gold hub and a fixed gold pointer at 12 o'clock.
// Motion (native driver): eases in from rest, spins, then decelerates smoothly
// (velocity matched between the two phases) to a clean stop on the winner,
// with one small pointer nudge. When locked, the winning slice turns gold and
// a soft golden glow fades in at the pointer.

const VB = 340; // drawing box
const C = VB / 2;
const R = 140; // slice radius
const RIM = 150; // rim centre line
const RIM_W = 12; // gold rim thickness
const SLICE_COLORS = ["#104A32", "#206447"]; // deep emerald / lighter emerald
const SLICE_ODD_LAST = "#18573C"; // used when an odd count would put two equal colours side by side
const OG_MARK = require("../../../../assets/og-mark-round.png");
const LABEL = "#FFF3D6";
const GOLD_LINE = "#D9B567";
const TURNS = 7;
const ACCEL_SHARE = 0.16; // part of the spin time spent speeding up
const DECEL_POWER = 4; // ease-out power of the slow-down

export function buildWheelSlices(participants, winner) {
  const winnerLabel = winner?.maskedWinnerName || "Winner";
  const winnerId = winner ? `win-${winner.rank}-${winner.publicWinnerId}` : "win-0";
  const pool = [];
  let skippedWinner = false;
  for (const p of participants || []) {
    if (pool.length >= 7) break;
    if (winner && !skippedWinner && p.maskedName === winner.maskedWinnerName) {
      skippedWinner = true;
      continue;
    }
    pool.push({ id: `p-${p.publicParticipantId}`, label: p.maskedName || "Entry", isWinner: false });
  }
  const slices = [{ id: winnerId, label: winnerLabel, isWinner: true }, ...pool];
  let pad = 0;
  while (slices.length < 6) {
    const fb = pool.length > 0 ? pool[pad % pool.length] : { id: `slot-${pad}`, label: `Entry #${pad + 1}` };
    slices.push({ id: `pad-${pad}-${fb.id}`, label: fb.label, isWinner: false });
    pad += 1;
  }
  const target = Math.min(2, slices.length - 1);
  const [win] = slices.splice(0, 1);
  slices.splice(target, 0, win);
  return { slices: slices.slice(0, 10), winnerIndex: target };
}

const toRad = (deg) => ((deg - 90) * Math.PI) / 180;
const polar = (radius, deg) => ({ x: C + radius * Math.cos(toRad(deg)), y: C + radius * Math.sin(toRad(deg)) });
const slicePath = (start, end, radius = R) => {
  const p1 = polar(radius, start);
  const p2 = polar(radius, end);
  return `M ${C} ${C} L ${p1.x} ${p1.y} A ${radius} ${radius} 0 ${end - start > 180 ? 1 : 0} 1 ${p2.x} ${p2.y} Z`;
};
// Fit a name inside its slice without cutting it: one line when it fits,
// otherwise two lines split at the space nearest the middle; the font shrinks
// only as much as needed (min 8). "…" is used only for names far too long
// for any slice (over ~26 characters).
const LABEL_START = 42; // just outside the hub
const LABEL_END = 132; // just inside the rim
const LABEL_LEN = LABEL_END - LABEL_START;
const LABEL_MID = (LABEL_START + LABEL_END) / 2;
const CHAR_W = 0.6; // average glyph width as a share of the font size
const MIN_FONT = 8;
function labelLayout(raw, count) {
  const text = String(raw || "Entry").trim();
  const base = count > 8 ? 11.5 : 13;
  const sliceRad = (Math.PI * 2) / count;
  const chord = 2 * LABEL_MID * Math.sin(sliceRad / 2); // slice width at the label
  const fitLen = (len) => LABEL_LEN / (CHAR_W * len);
  if (fitLen(text.length) >= base) return { lines: [text], fontSize: base };
  const spaces = [...text.matchAll(/\s+/g)].map((m) => m.index);
  if (spaces.length) {
    const half = text.length / 2;
    const cut = spaces.reduce((a, b) => (Math.abs(b - half) < Math.abs(a - half) ? b : a));
    const lines = [text.slice(0, cut).trim(), text.slice(cut).trim()];
    const longest = Math.max(...lines.map((l) => l.length));
    const fontSize = Math.max(MIN_FONT, Math.min(base, fitLen(longest), (chord * 0.86) / 2.3));
    return { lines, fontSize };
  }
  const fontSize = Math.max(MIN_FONT, Math.min(base, fitLen(text.length)));
  const maxChars = Math.floor(LABEL_LEN / (CHAR_W * fontSize));
  return { lines: [text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text], fontSize };
}

const STUDS = Array.from({ length: 24 }, (_, i) => ({ ...polar(RIM, (i * 360) / 24), gold: i % 2 === 0 }));

// Static wheel face (re-drawn only when the slices or the locked state change).
const WheelFace = memo(function WheelFace({ slices, winnerIndex, locked, px }) {
  const count = slices.length;
  const sliceDeg = 360 / count;
  // One font size for every name (the size the longest name needs), so the
  // wheel reads evenly.
  const layouts = slices.map((s) => labelLayout(s.label, count));
  const fontSize = Math.min(...layouts.map((l) => l.fontSize));
  const lineH = fontSize * 1.15;
  return (
    <Svg width={px} height={px} viewBox={`0 0 ${VB} ${VB}`}>
      <Defs>
        <LinearGradient id="wheelRim" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFF1C1" />
          <Stop offset="0.35" stopColor="#D4AF37" />
          <Stop offset="0.65" stopColor="#B8860B" />
          <Stop offset="1" stopColor="#F3DFA2" />
        </LinearGradient>
        <LinearGradient id="wheelWin" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFE9A8" />
          <Stop offset="0.55" stopColor="#E2B84F" />
          <Stop offset="1" stopColor="#B8860B" />
        </LinearGradient>
        <RadialGradient id="wheelHub" cx="38%" cy="32%" r="75%">
          <Stop offset="0" stopColor="#FFF1C1" />
          <Stop offset="0.55" stopColor="#D4AF37" />
          <Stop offset="1" stopColor="#7A4E10" />
        </RadialGradient>
        <RadialGradient id="wheelShade" cx="50%" cy="50%" r="50%">
          <Stop offset="0.7" stopColor="#000000" stopOpacity={0} />
          <Stop offset="1" stopColor="#000000" stopOpacity={0.22} />
        </RadialGradient>
      </Defs>

      {/* rim */}
      <Circle cx={C} cy={C} r={RIM} fill="none" stroke="url(#wheelRim)" strokeWidth={RIM_W} />
      <Circle cx={C} cy={C} r={RIM + RIM_W / 2} fill="none" stroke="#8A6414" strokeWidth={1} strokeOpacity={0.5} />

      {/* slices */}
      {slices.map((slice, i) => {
        const start = i * sliceDeg;
        const isWin = locked && i === winnerIndex;
        const base = count % 2 === 1 && i === count - 1 ? SLICE_ODD_LAST : SLICE_COLORS[i % 2];
        const mid = start + sliceDeg / 2;
        const { lines } = layouts[i];
        return (
          <G key={slice.id}>
            <Path d={slicePath(start, start + sliceDeg)} fill={isWin ? "url(#wheelWin)" : base} stroke={GOLD_LINE} strokeWidth={1.2} strokeOpacity={0.85} />
            <G transform={`translate(${C} ${C}) rotate(${mid - 90})`}>
              {lines.map((line, li) => (
                <SvgText
                  key={li}
                  x={LABEL_MID}
                  y={(li - (lines.length - 1) / 2) * lineH + fontSize * 0.36}
                  textAnchor="middle"
                  fill={isWin ? "#3A2608" : LABEL}
                  fontSize={fontSize}
                  fontWeight={isWin ? "700" : "600"}
                >
                  {line}
                </SvgText>
              ))}
            </G>
          </G>
        );
      })}
      {/* depth at the edge */}
      <Circle cx={C} cy={C} r={R} fill="url(#wheelShade)" />
      <Circle cx={C} cy={C} r={R} fill="none" stroke="#F3DFA2" strokeWidth={1} strokeOpacity={0.7} />

      {/* studs: alternating gold / silver */}
      {STUDS.map((s, i) => (
        <Circle key={i} cx={s.x} cy={s.y} r={s.gold ? 2.7 : 2.2} fill={s.gold ? "#FFF3C4" : "#E6E9ED"} stroke={s.gold ? "#B8860B" : "#9AA3AD"} strokeWidth={0.6} />
      ))}

      {/* hub */}
      <Circle cx={C} cy={C} r={36} fill="url(#wheelHub)" stroke="#8A6414" strokeWidth={1.5} />
      <Circle cx={C} cy={C} r={26} fill="#104A32" stroke="#F3DFA2" strokeWidth={1.4} />
    </Svg>
  );
});

// Times (ms from the spin start) when the pointer passes a slice divider, from
// the same two-phase curve the animation uses, so each tick matches the wheel
// exactly (fast at full speed, slowing down to the stop).
function tickTimes(target, sliceDeg, t1, t2, d1) {
  const times = [];
  const d2 = target - d1;
  for (let a = sliceDeg; a < target - 1; a += sliceDeg) {
    const t = a <= d1
      ? t1 * Math.sqrt(a / d1)
      : t1 + t2 * (1 - Math.pow(1 - (a - d1) / d2, 1 / DECEL_POWER));
    if (!times.length || t - times[times.length - 1] >= 45) times.push(t); // keep ticks distinct
  }
  return times;
}

// Fixed gold pointer at 12 o'clock.
const PTR_W = 34;
const PTR_H = 40;
const Pointer = memo(function Pointer({ k = 1 }) {
  return (
    <Svg width={PTR_W * k} height={PTR_H * k} viewBox="0 0 34 40">
      <Defs>
        <LinearGradient id="ptrGold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFF1C1" />
          <Stop offset="0.5" stopColor="#D4AF37" />
          <Stop offset="1" stopColor="#8A6414" />
        </LinearGradient>
      </Defs>
      <Path d="M17 39 L4 12 A13 13 0 1 1 30 12 Z" fill="url(#ptrGold)" stroke="#6E4E0E" strokeWidth={1.2} />
      <Circle cx={17} cy={12} r={4.6} fill="#0E4A30" stroke="#FFF1C1" strokeWidth={1.2} />
    </Svg>
  );
});

function LuckyDrawWheel({ participants, winner, locked, reduced, spinDurationSec = 8.2, size, sound = false }) {
  const { width } = useWindowDimensions();
  // Large and responsive: about 88% of the screen width (at most 90%).
  const px = Math.round(Math.max(200, Math.min(size ?? width * 0.88, width * 0.9)));
  const ptrK = Math.max(1, px / 280) * 1.15; // pointer grows with the wheel

  const { slices, winnerIndex } = useMemo(
    () => buildWheelSlices(participants, winner),
    // Built once per winner so the wheel never reshuffles mid-spin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [winner?.publicWinnerId, winner?.rank],
  );
  const sliceDeg = 360 / slices.length;
  // Winner slice centre ends exactly under the pointer.
  const target = TURNS * 360 + (360 - (winnerIndex * sliceDeg + sliceDeg / 2));

  const angle = useRef(new Animated.Value(reduced ? target : 0)).current; // degrees
  const nudge = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(locked ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      angle.setValue(target);
      return undefined;
    }
    angle.setValue(0);
    nudge.setValue(0);
    const total = Math.round(spinDurationSec * 1000);
    const t1 = Math.round(total * ACCEL_SHARE);
    const t2 = total - t1;
    // Same speed where the two phases meet: ease-in(quad) ends at 2·d1/t1,
    // ease-out(power n) starts at n·d2/t2.
    const d1 = target / (1 + (2 * t2) / (DECEL_POWER * t1));
    const anim = Animated.sequence([
      Animated.timing(angle, { toValue: d1, duration: t1, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(angle, { toValue: target, duration: t2, easing: Easing.out(Easing.poly(DECEL_POWER)), useNativeDriver: true }),
      // Pointer settles with one small nudge.
      Animated.sequence([
        Animated.timing(nudge, { toValue: 1, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(nudge, { toValue: 0, friction: 5, tension: 120, useNativeDriver: true }),
      ]),
    ]);
    anim.start();
    // Ticks in step with the wheel (no JS work per frame: scheduled up front).
    const timers = sound ? tickTimes(target, sliceDeg, t1, t2, d1).map((ms) => setTimeout(() => playLuckySound("tick"), ms)) : [];
    return () => {
      anim.stop();
      timers.forEach(clearTimeout);
    };
  }, [angle, nudge, reduced, spinDurationSec, target, sound, sliceDeg]);

  useEffect(() => {
    if (!locked) {
      glow.setValue(0);
      return undefined;
    }
    if (reduced) {
      glow.setValue(1);
      return undefined;
    }
    const a = Animated.timing(glow, { toValue: 1, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [locked, reduced, glow]);

  const rotate = angle.interpolate({ inputRange: [0, target], outputRange: ["0deg", `${target}deg`] });
  const pointerRotate = nudge.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-9deg"] });
  const scale = px / VB;
  // Glow wedge sits over the slice under the pointer (fixed, not rotating).
  const glowPath = slicePath(-sliceDeg / 2, sliceDeg / 2, R + 4);
  const shownName = winner ? winnerDisplayName(winner).name : "";

  return (
    <View style={styles.stage} accessibilityLabel="Lucky draw spinning wheel">
      <View style={[styles.wheelBox, { width: px, height: px }]}>
        <Animated.View style={{ width: px, height: px, transform: [{ rotate }] }}>
          <WheelFace slices={slices} winnerIndex={winnerIndex} locked={locked} px={px} />
        </Animated.View>

        {/* golden glow on the winning slice (under the pointer) */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glow }]}>
          <Svg width={px} height={px} viewBox={`0 0 ${VB} ${VB}`}>
            <Defs>
              <RadialGradient id="wheelGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0.35" stopColor="#FFE9A8" stopOpacity={0} />
                <Stop offset="1" stopColor="#FFE9A8" stopOpacity={0.5} />
              </RadialGradient>
            </Defs>
            <Path d={glowPath} fill="url(#wheelGlow)" stroke="#FFE9A8" strokeWidth={2.5} strokeOpacity={0.9} />
          </Svg>
        </Animated.View>

        {/* OxyGold symbol at the centre (stays upright) */}
        <View pointerEvents="none" style={[styles.hubIcon, { width: px, height: px }]}>
          <Image
            source={OG_MARK}
            style={{ width: Math.round(46 * scale), height: Math.round(46 * scale), borderRadius: Math.round(23 * scale) }}
            accessibilityIgnoresInvertColors
          />
        </View>

        {/* pointer */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pointer,
            {
              top: -16 * ptrK,
              left: px / 2 - (PTR_W * ptrK) / 2,
              width: PTR_W * ptrK,
              height: PTR_H * ptrK,
              transform: [{ translateY: -8 * ptrK }, { rotate: pointerRotate }, { translateY: 8 * ptrK }],
            },
          ]}
        >
          <Pointer k={ptrK} />
        </Animated.View>
      </View>

      {locked && winner ? (
        <View style={styles.winnerTag}>
          <Ionicons name="trophy" size={14} color="#8A6414" />
          <Text style={styles.winnerTagText} numberOfLines={2}>
            Winner <Text style={styles.winnerTagStrong}>{shownName}</Text>
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: "center", paddingTop: 22 },
  wheelBox: { alignItems: "center", justifyContent: "center" },
  hubIcon: { position: "absolute", top: 0, left: 0, alignItems: "center", justifyContent: "center" },
  pointer: { position: "absolute" },
  winnerTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EAD7A6",
    backgroundColor: "#FFF8E8",
    maxWidth: "92%",
  },
  winnerTagText: { fontSize: 13, color: "#3A2618", flexShrink: 1, textAlign: "center" },
  winnerTagStrong: { fontWeight: "800" },
});

export default memo(LuckyDrawWheel);
