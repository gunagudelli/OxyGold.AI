import React, { memo } from "react";
import { StyleSheet, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { soundIcon, useLuckySoundMuted } from "./luckySound";

// Speaker button for the Lucky Draw sounds (one setting for the whole draw).
function SoundToggle({ color = "#1F1A14", background = "rgba(0,0,0,0.06)", size = 34, style }) {
  const [muted, toggle] = useLuckySoundMuted();
  return (
    <TouchableOpacity
      onPress={toggle}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={muted ? "Turn draw sound on" : "Mute draw sound"}
      style={[styles.btn, { width: size, height: size, borderRadius: size / 2, backgroundColor: background }, style]}
    >
      <Ionicons name={soundIcon(muted)} size={Math.round(size * 0.52)} color={color} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: "center", justifyContent: "center" },
});

export default memo(SoundToggle);
