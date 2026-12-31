import React, { memo, useState } from "react";
import { LayoutAnimation, Platform, StyleSheet, Text, TouchableOpacity, UIManager, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { UI } from "./campaignUi";
import { FadeInView, Rotate, isReduceMotion } from "./motion";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental && !global?.nativeFabricUIManager) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// A compact card whose body opens on tap. Use `open`/`onToggle` to control it
// from outside, or leave them out and it manages its own state.
function CollapsibleSection({ icon, title, summary, open, onToggle, initiallyOpen = false, children }) {
  const [localOpen, setLocalOpen] = useState(initiallyOpen);
  const isOpen = open ?? localOpen;
  const toggle = () => {
    if (!isReduceMotion()) LayoutAnimation.configureNext(LayoutAnimation.create(220, "easeInEaseOut", "opacity"));
    if (onToggle) onToggle();
    else setLocalOpen((v) => !v);
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.header}
        onPress={toggle}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
      >
        {icon ? (
          <View style={styles.icon}>
            <Ionicons name={icon} size={15} color={UI.gold} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{title}</Text>
          {!isOpen && summary ? (
            <Text style={styles.summary} numberOfLines={1}>{summary}</Text>
          ) : null}
        </View>
        <Rotate open={isOpen}>
          <Ionicons name="chevron-down" size={18} color={UI.muted} />
        </Rotate>
      </TouchableOpacity>
      {isOpen ? <FadeInView distance={6} style={styles.body}>{children}</FadeInView> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderTopWidth: 1, borderTopColor: UI.line },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: UI.line,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 14, fontWeight: "600", color: UI.ink },
  summary: { fontSize: 12, color: UI.muted, marginTop: 2 },
  body: { paddingBottom: 16, gap: 10 },
});

export default memo(CollapsibleSection);
