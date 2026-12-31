import React, { useState } from "react";
import { Image, Modal, Pressable, StatusBar, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useVideoPlayer, VideoView } from "expo-video";
import { UI } from "./campaignUi";
import * as DS from "../../theme";

// Short guide video (login → buy → entry code → live draw → winner), bundled with the app.
const GUIDE_VIDEO = require("../../../../assets/videos/lucky-draw-how-to.mp4");
const VIDEO_RATIO = 540 / 1260;
// "How to Participate?" artwork for the Home banner (cropped copy of assets/How to Participate Badge.png).
const BADGE = require("../../../../assets/how-to-participate-badge.jpg");
const BADGE_RATIO = 960 / 475;

// The player only exists while the sheet is open, so nothing loads or plays in the background.
function GuidePlayer({ onClose: close }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(GUIDE_VIDEO, (p) => {
    p.loop = false;
    p.play();
  });
  // Stop playback first so the video surface never lingers on screen while the sheet closes.
  const onClose = () => {
    try { player.pause(); } catch {}
    close();
  };
  // Phone-sized player in the middle of the screen (not edge to edge).
  const maxH = (height - insets.top - insets.bottom - 72) * 0.92;
  const videoW = Math.min(width * 0.86, 380, maxH * VIDEO_RATIO);
  const videoH = videoW / VIDEO_RATIO;

  return (
    <View style={[styles.stage, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
      <StatusBar barStyle="light-content" />
      <View style={[styles.topBar, { width: videoW }]}>
        <Text style={styles.topTitle} numberOfLines={1}>How to participate</Text>
        <Pressable onPress={onClose} hitSlop={12} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Close video">
          <Ionicons name="close" size={22} color="#FFF8E7" />
        </Pressable>
      </View>
      <VideoView
        player={player}
        style={[styles.video, { width: videoW, height: videoH }]}
        contentFit="contain"
        nativeControls
        allowsFullscreen
      />
    </View>
  );
}

// variant "row" (default): the compact button on the campaign page.
// variant "badge": same row with the How to Participate artwork as a small thumbnail (Home).
export default function HowToParticipateVideo({ style, variant = "row" }) {
  const [open, setOpen] = useState(false);
  const sheet = (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={() => setOpen(false)}>
      {open ? <GuidePlayer onClose={() => setOpen(false)} /> : null}
    </Modal>
  );
  if (variant === "badge") {
    return (
      <>
        <Pressable
          onPress={() => setOpen(true)}
          style={({ pressed }) => [styles.button, styles.badgeRow, pressed && styles.pressed, style]}
          accessibilityRole="button"
          accessibilityLabel="Watch how to participate video"
        >
          <Image source={BADGE} style={styles.badgeThumb} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.label} maxFontSizeMultiplier={1.3}>Watch How to Participate Lucky Draw Campaign</Text>
            <View style={styles.subRow}>
              <Ionicons name="play-circle" size={14} color={UI.maroon} />
              <Text style={styles.sub} maxFontSizeMultiplier={1.3}>1-minute video guide</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={UI.gold} />
        </Pressable>
        {sheet}
      </>
    );
  }
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.button, pressed && styles.pressed, style]}
        accessibilityRole="button"
        accessibilityLabel="Watch how to participate"
      >
        <View style={styles.iconWrap}>
          <Ionicons name="play" size={16} color="#FFFFFF" style={{ marginLeft: 2 }} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label} maxFontSizeMultiplier={1.3}>Watch How to Participate</Text>
          <Text style={styles.sub} maxFontSizeMultiplier={1.3}>1-minute video guide</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={UI.gold} />
      </Pressable>
      {sheet}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: DS.spacing.cardPadding,
    borderRadius: DS.radius.card,
    backgroundColor: "#F7EDD6",
  },
  pressed: { opacity: 0.85 },
  // Home row: very light cream (campaign-page button keeps its champagne look).
  badgeRow: { paddingVertical: 7, paddingLeft: 7, backgroundColor: "transparent" }, // sits on the Home page background
  badgeThumb: { width: 84, height: 84 / BADGE_RATIO, borderRadius: DS.radius.sm },
  subRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 1 },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: UI.maroon,
  },
  label: DS.textStyles.headline,
  sub: { ...DS.textStyles.caption, marginTop: 1 },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(14,10,4,0.94)" },
  video: { borderRadius: 16, borderWidth: 2, borderColor: "#D4A64A", backgroundColor: "#000", overflow: "hidden" },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  topTitle: { flex: 1, color: "#F1DDA4", fontSize: 16, fontWeight: "700" },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.12)" },
});
