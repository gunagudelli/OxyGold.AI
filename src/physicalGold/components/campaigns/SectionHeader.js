import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { TEXT } from "./campaignUi";

// Section heading used across the campaign screen: one title + optional right slot.
// (`eyebrow` is accepted for older callers but no longer shown: one heading per section.)
function SectionHeader({ title, right, style }) {
  return (
    <View style={[styles.row, style]}>
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
      </View>
      {right ?? null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 10 },
  texts: { flex: 1 },
  title: TEXT.title,
});

export default memo(SectionHeader);
