import * as pgTheme from "../theme";
import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

export default function PgLoader({ label = "Loading…", fullscreen = true, dark = false }) {
  return (
    <View
      style={[styles.container, fullscreen && styles.fullscreen, dark && styles.dark]}
      accessibilityRole="progressbar"
      accessibilityLiveRegion="polite"
      accessibilityLabel={label || "Loading"}
      accessibilityState={{ busy: true }}
    >
      <ActivityIndicator size="small" color={dark ? pgTheme.colors.onChromeMuted : pgTheme.colors.primary} />
      {!!label && <Text style={[styles.label, dark && styles.labelDark]}>{label}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 20, paddingVertical: 28 },
  fullscreen: { flex: 1, backgroundColor: pgTheme.colors.bgSubtle },
  dark: { backgroundColor: pgTheme.colors.chromeDeep },
  label: { color: pgTheme.colors.textMuted, fontSize: pgTheme.type.body.fontSize, fontWeight: "500", textAlign: "center" },
  labelDark: { color: pgTheme.colors.onChromeMuted },
});
