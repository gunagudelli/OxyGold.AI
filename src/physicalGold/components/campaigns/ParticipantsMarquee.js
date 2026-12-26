import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { CARD, UI } from "./campaignUi";
import { useReduceMotion } from "./luckyFx";

// Verified participants of the selected draw as a compact strip that drifts
// slowly from right to left in an endless loop (masked name + entry number).
// - Only the participant list the campaign page already loaded: no API calls.
// - One native-driver animation (runs on the UI thread, no per-frame renders);
//   it restarts only when the list itself changes.
// - Seamless: the row is drawn twice and moves exactly one row width.
// - Short lists that fit on screen stay still; reduce-motion users get a
//   plain swipeable row.

const SPEED = 28; // dp per second: a gentle drift
const FADE = ["rgba(255,255,255,1)", "rgba(255,255,255,0)"]; // card is white

const initials = (name) => String(name || "?").replace(/[^A-Za-z ]/g, "").trim().slice(0, 1).toUpperCase() || "?";

const Chip = memo(function Chip({ p }) {
  const winner = String(p.participationStatus || "").toUpperCase() === "WINNER";
  return (
    <View style={[styles.chip, winner && styles.chipWinner]}>
      <View style={[styles.avatar, winner && styles.avatarWinner]}>
        {winner ? <Ionicons name="trophy" size={11} color={UI.gold} /> : <Text style={styles.avatarText}>{initials(p.maskedName)}</Text>}
      </View>
      <View>
        <Text style={styles.name} numberOfLines={1}>{p.maskedName}</Text>
        <Text style={styles.code}>#{p.publicParticipantId}</Text>
      </View>
    </View>
  );
});

function Row({ items, onLayout }) {
  return (
    <View style={styles.row} onLayout={onLayout}>
      {items.map((p) => <Chip key={String(p.publicParticipantId)} p={p} />)}
    </View>
  );
}

function ParticipantsMarquee({ participants, total, active = true }) {
  const reduced = useReduceMotion();
  // Unique, real entries only; identity changes only when the content does.
  const sig = (participants || []).map((p) => `${p?.publicParticipantId}:${p?.maskedName}:${p?.participationStatus}`).join("|");
  const items = useMemo(() => {
    const seen = new Set();
    return (participants || []).filter((p) => {
      const id = p?.publicParticipantId;
      if (id == null || !p?.maskedName || seen.has(String(id))) return false;
      seen.add(String(id));
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const [boxW, setBoxW] = useState(0);
  const [rowW, setRowW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const moving = !reduced && boxW > 0 && rowW > boxW;

  useEffect(() => {
    if (!moving || !active) return undefined;
    // Right → left: slide one row width to the left, jump back (same picture).
    x.setValue(0);
    const anim = Animated.loop(
      Animated.timing(x, { toValue: -rowW, duration: Math.round((rowW / SPEED) * 1000), easing: Easing.linear, useNativeDriver: true }),
    );
    anim.start();
    return () => anim.stop();
  }, [moving, active, rowW, x]);

  if (!items.length) return null;
  const count = Number(total) > 0 ? Number(total) : items.length;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="people" size={14} color={UI.gold} />
        <Text style={styles.title}>In this draw</Text>
        <Text style={styles.count}>{count} verified</Text>
      </View>
      <View style={styles.box} onLayout={(e) => setBoxW(Math.round(e.nativeEvent.layout.width))}>
        {reduced ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Row items={items} />
          </ScrollView>
        ) : (
          <Animated.View style={[styles.track, moving && { transform: [{ translateX: x }] }]}>
            <Row items={items} onLayout={(e) => setRowW(Math.round(e.nativeEvent.layout.width))} />
            {moving ? <Row items={items} /> : null}
          </Animated.View>
        )}
        {moving ? (
          <>
            <LinearGradient pointerEvents="none" colors={FADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.fade, styles.fadeLeft]} />
            <LinearGradient pointerEvents="none" colors={FADE} start={{ x: 1, y: 0 }} end={{ x: 0, y: 0 }} style={[styles.fade, styles.fadeRight]} />
          </>
        ) : null}
      </View>
    </View>
  );
}

export default memo(ParticipantsMarquee);

const styles = StyleSheet.create({
  card: { ...CARD, paddingVertical: 12, gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14 },
  title: { flex: 1, fontSize: 14, fontWeight: "600", color: UI.ink },
  count: { fontSize: 12, fontWeight: "600", color: UI.gold },
  box: { overflow: "hidden" },
  track: { flexDirection: "row", alignSelf: "flex-start" },
  row: { flexDirection: "row", paddingLeft: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: UI.creamLine,
    backgroundColor: UI.cream,
    marginRight: 8,
  },
  chipWinner: { borderColor: UI.goldBright, backgroundColor: UI.goldSoft },
  avatar: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: UI.goldSoft },
  avatarWinner: { backgroundColor: "#FFFFFF" },
  avatarText: { fontSize: 11, fontWeight: "700", color: UI.gold },
  name: { fontSize: 12, fontWeight: "600", color: UI.ink, maxWidth: 140 },
  code: { fontSize: 11, color: UI.muted, marginTop: 1 },
  fade: { position: "absolute", top: 0, bottom: 0, width: 18 },
  fadeLeft: { left: 0 },
  fadeRight: { right: 0 },
});
