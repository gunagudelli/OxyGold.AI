import React, { memo, useEffect } from "react";
import { Image, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import { useVideoPlayer, VideoView } from "expo-video";
import useAppActive from "../hooks/useAppActive";

// New Year 2027 header for Home (status bar + bar): the video is only the animated
// chocolate night sky, fireworks and confetti; the "Happy New Year 2027 · OXYGOLD.AI"
// text is a sharp image on top, so it stays crisp on every phone (video blurs text).
// Display only: muted, loops, no controls; pauses whenever the screen is not
// in front or the app is in the background (saves battery and data).
const NEW_YEAR_STRIP = require("../../../assets/videos/new-year-2027-header-bg.mp4"); // 1080×260, loops every 8 s
const NEW_YEAR_TEXT = require("../../../assets/new-year-2027-header-text.png"); // 1013×200, transparent

// Seasonal: the header goes back to the normal brown bar after this date (phone time).
export const NEW_YEAR_HEADER_UNTIL = new Date(2027, 0, 1, 23, 59, 59); // shown 31 Dec 2026 and 1 Jan 2027
export const showNewYearHeader = () => Date.now() <= NEW_YEAR_HEADER_UNTIL.getTime();

// Fills its parent; render it behind the header's buttons.
function NewYearHeaderVideo({ style }) {
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const appActive = useAppActive();
  const playing = focused && appActive;
  const player = useVideoPlayer(NEW_YEAR_STRIP, (p) => {
    p.loop = true;
    p.muted = true;
  });

  useEffect(() => {
    try {
      if (playing) player.play();
      else player.pause();
    } catch {
      // player released while the screen closes: nothing to do
    }
  }, [playing, player]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.base, style]} accessible={false} importantForAccessibility="no-hide-descendants">
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        allowsFullscreen={false}
        allowsPictureInPicture={false}
        surfaceType="textureView"
      />
      {/* Text sits in the bar (below the status bar), clear of the search button. */}
      <View style={[styles.textArea, { top: insets.top }]}>
        <Image source={NEW_YEAR_TEXT} style={styles.text} resizeMode="contain" fadeDuration={0} />
      </View>
    </View>
  );
}

export default memo(NewYearHeaderVideo);

const styles = StyleSheet.create({
  // The clip's own dark brown, so there is no flash before the first frame.
  base: { backgroundColor: "#2A1A0E", overflow: "hidden" },
  textArea: { position: "absolute", left: 12, right: 58, bottom: 3, alignItems: "center", justifyContent: "center" },
  text: { width: "100%", height: "100%" },
});
