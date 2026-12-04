import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo, Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { colors, layout, radius, space, type } from "../theme";
import { TEAM, openInfoLink } from "./HomeTrustSections";

// ─── Leadership Team strip (Home) ───────────────────────────────────────────
// A continuous right-to-left marquee of the leadership cards.
//  • Seamless loop: the list is rendered twice; once the first copy has fully
//    scrolled out, the position jumps back to 0 (invisible, both copies match).
//  • Native-driver transform only — no re-renders while it moves.
//  • Pauses while touched (so a card can be tapped) and while Home is not the
//    focused screen; resumes exactly where it stopped.
//  • "Reduce motion" on: no animation, a normal swipeable row instead.
// Tapping a card opens that person's LinkedIn profile.

const CARD_W = 132;
const GAP = space.md;
const SPEED = 28; // dp per second — slow enough to read names comfortably

const MemberCard = memo(({ member, hidden }) => (
  <Pressable
    accessibilityRole="link"
    accessibilityLabel={`${member.name}, ${member.role}. Opens LinkedIn`}
    // The duplicate copy is decoration for the loop — hide it from screen readers.
    accessible={!hidden}
    importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
    accessibilityElementsHidden={hidden}
    onPress={() => openInfoLink(member.linkedin)}
    style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
  >
    <View style={styles.ring}>
      <Image source={member.img} style={styles.photo} resizeMode="cover" />
    </View>
    <Text style={styles.name} numberOfLines={2}>{member.name}</Text>
    <Text style={styles.role} numberOfLines={2}>{member.role}</Text>
    <View style={styles.linkedin}>
      <Ionicons name="logo-linkedin" size={12} color={colors.goldInk} />
      <Text style={styles.linkedinText}>Profile</Text>
    </View>
  </Pressable>
));

function LeadershipMarquee() {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [setWidth, setSetWidth] = useState(0); // width of ONE copy of the list
  const x = useRef(new Animated.Value(0)).current;
  const anim = useRef(null);
  const paused = useRef(false);
  const focused = useRef(true);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduceMotion(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", setReduceMotion);
    return () => { alive = false; sub?.remove?.(); };
  }, []);

  const stop = useCallback(() => {
    anim.current?.stop();
    anim.current = null;
  }, []);

  // Move from the current position to -setWidth, then wrap to 0 and repeat.
  const run = useCallback(() => {
    if (!setWidth || reduceMotion || paused.current || !focused.current) return;
    stop();
    x.stopAnimation((from) => {
      const start = from <= -setWidth || from > 0 ? 0 : from;
      x.setValue(start);
      const remaining = setWidth + start; // start is ≤ 0
      anim.current = Animated.timing(x, {
        toValue: -setWidth,
        duration: (remaining / SPEED) * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      });
      anim.current.start(({ finished }) => {
        if (finished) { x.setValue(0); run(); }
      });
    });
  }, [setWidth, reduceMotion, stop, x]);

  useEffect(() => { run(); return stop; }, [run, stop]);

  // Only animate while Home is on screen (saves battery, no off-screen work).
  useFocusEffect(useCallback(() => {
    focused.current = true;
    run();
    return () => { focused.current = false; stop(); };
  }, [run, stop]));

  const pause = () => { paused.current = true; stop(); };
  const resume = () => { paused.current = false; run(); };

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Leadership Team</Text>
        <Text style={styles.subtitle}>The people behind OXYGOLD.AI</Text>
      </View>

      {reduceMotion ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.staticRow}>
          {TEAM.map((m) => <MemberCard key={m.name} member={m} />)}
        </ScrollView>
      ) : (
        <View style={styles.viewport} onTouchStart={pause} onTouchEnd={resume} onTouchCancel={resume}>
          <Animated.View style={[styles.track, { transform: [{ translateX: x }] }]}>
            <View
              style={styles.copy}
              onLayout={(e) => {
                const w = Math.round(e.nativeEvent.layout.width);
                if (w && w !== setWidth) setSetWidth(w);
              }}
            >
              {TEAM.map((m) => <MemberCard key={m.name} member={m} />)}
            </View>
            <View style={styles.copy}>
              {TEAM.map((m) => <MemberCard key={`dup-${m.name}`} member={m} hidden />)}
            </View>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.xxl },
  header: { paddingHorizontal: layout.gutter, marginBottom: space.md },
  title: { fontSize: type.priceLarge.fontSize, fontWeight: "700", color: colors.text },
  subtitle: { marginTop: space.xs, fontSize: type.body.fontSize, color: colors.textMuted },
  viewport: { marginStart: layout.gutter - GAP, overflow: "hidden" },
  track: { flexDirection: "row" },
  // Each copy ends with the same gap it starts with, so the loop seam is even.
  copy: { flexDirection: "row", gap: GAP, paddingLeft: GAP },
  staticRow: { gap: GAP, paddingHorizontal: layout.gutter },
  card: {
    width: CARD_W,
    alignItems: "center",
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.bgSubtle,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  cardPressed: { backgroundColor: colors.primaryTint },
  ring: {
    width: 76, height: 76, borderRadius: 38,
    borderWidth: 2, borderColor: colors.goldSoft,
    padding: 2, backgroundColor: colors.bg,
  },
  photo: { width: "100%", height: "100%", borderRadius: 36, backgroundColor: colors.bgSubtle },
  // Full names wrap to 2 lines (reserved) so every card has the same height.
  name: { marginTop: space.sm, minHeight: 34, fontSize: 13, lineHeight: 17, fontWeight: "700", color: colors.text, textAlign: "center" },
  role: { marginTop: 2, minHeight: 30, fontSize: 11, lineHeight: 15, color: colors.textMuted, textAlign: "center" },
  linkedin: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  linkedinText: { fontSize: 11, fontWeight: "600", color: colors.goldInk },
});

export default memo(LeadershipMarquee);
