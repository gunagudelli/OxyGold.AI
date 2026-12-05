import React, { memo } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { colors, layout, space } from "../theme";

const CHIP_HEIGHT = 36;
const SLOP = (layout.touchTarget - CHIP_HEIGHT) / 2;
const HIT_SLOP = { top: SLOP, bottom: SLOP, left: 2, right: 2 };

/**
 * Horizontal single-select chips.
 * options: { key, label }[]; selected: key; onSelect(key)
 */
function FilterChips({ options, selected, onSelect, accessibilityLabel, light = false }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityLabel={accessibilityLabel}
    >
      {options.map(({ key, label }) => {
        const active = key === selected;
        return (
          <Pressable
            key={String(key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${accessibilityLabel ? `${accessibilityLabel}: ` : ""}${label}`}
            hitSlop={HIT_SLOP}
            onPress={() => onSelect(key)}
            style={({ pressed }) => [styles.chip, active && (light ? styles.lightActive : styles.chipActive), pressed && !active && styles.chipPressed]}
          >
            <Text style={[styles.label, active && (light ? styles.lightLabel : styles.labelActive)]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space.sm, gap: space.sm, paddingVertical: SLOP },
  chip: {
    minHeight: CHIP_HEIGHT,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: CHIP_HEIGHT / 2,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  lightActive: { backgroundColor: colors.primaryTint, borderColor: colors.primaryBorder },
  chipPressed: { backgroundColor: colors.imageTile },
  label: { fontSize: 13, fontWeight: "500", color: colors.cardInk },
  labelActive: { color: colors.onPrimary, fontWeight: "600" },
  lightLabel: { color: colors.goldInk, fontWeight: "600" },
});

export default memo(FilterChips);
