import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { Animated, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useVideoPlayer, VideoView } from "expo-video";
import useAppActive from "../hooks/useAppActive";
import { showNewYearHeader } from "./NewYearHeader";

// Full-screen New Year 2027 welcome, shown once each time the app opens (on Home)
// and only on 31 Dec 2026 and 1 Jan 2027, the same days as the New Year header.
// The clip is the OXYGOLD.AI gold "Happy New Year 2027" video, fitted to tall phone
// screens (dark top/bottom added, nothing cropped). It closes by itself when it ends
// (about 9.5 s), and Skip closes it at once.
const INTRO = require("../../../assets/videos/new-year-2027-intro.mp4"); // 1080×2400, 9.4 s, no sound
const SHOW_MS = 10000;
const FADE_MS = 450;

let shownThisLaunch = false;

function NewYearIntro() {
  const insets = useSafeAreaInsets();
  const appActive = useAppActive();
  const [visible, setVisible] = useState(() => !shownThisLaunch && showNewYearHeader());
  const opacity = useRef(new Animated.Value(1)).current;
  const closing = useRef(false);
  const player = useVideoPlayer(visible ? INTRO : null, (p) => {
    p.loop = false;
    p.muted = true;
    p.play();
  });

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(() => {
      try {
        player.pause();
      } catch {
        // player already released
      }
      setVisible(false);
    });
  }, [opacity, player]);

  useEffect(() => {
    if (!visible) return undefined;
    shownThisLaunch = true;
    const t = setTimeout(close, SHOW_MS);
    const sub = player.addListener("playToEnd", close);
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [visible, player, close]);

  // Leaving the app during the intro ends it, so it never replays on return.
  useEffect(() => {
    if (visible && !appActive) close();
  }, [visible, appActive, close]);

  if (!visible) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <Animated.View style={[styles.root, { opacity }]} accessible accessibilityLabel="Happy New Year 2027. Welcome to OXYGOLD.AI">
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
          allowsPictureInPicture={false}
          surfaceType="textureView"
        />
        <View style={[styles.skipWrap, { top: insets.top + 12 }]}>
          <Pressable
            onPress={close}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Skip"
            style={({ pressed }) => [styles.skip, pressed && styles.skipPressed]}
          >
            <Text style={styles.skipText}>Skip  ✕</Text>
          </Pressable>
        </View>
      </Animated.View>
    </Modal>
  );
}

export default memo(NewYearIntro);

const styles = StyleSheet.create({
  // The clip's own night-sky colour, so there is no flash before the first frame.
  root: { flex: 1, backgroundColor: "#040402" },
  skipWrap: { position: "absolute", right: 16 },
  skip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(226,180,90,0.7)",
    backgroundColor: "rgba(20,12,8,0.55)",
  },
  skipPressed: { opacity: 0.7 },
  skipText: { color: "#F6E3B4", fontSize: 13, fontWeight: "700", letterSpacing: 0.4 },
});
