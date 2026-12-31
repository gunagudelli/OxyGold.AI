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
function FilterChips({ options, selected, onSelect, accessibilityLabel, light = false, maroon = false }) {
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
            style={({ pressed }) => [styles.chip, light && styles.lightChip, active && (light ? styles.lightActive : styles.chipActive), active && maroon && styles.maroonActive, pressed && !active && styles.chipPressed]}
          >
            <Text style={[styles.label, light && styles.lightChipLabel, active && (light ? styles.lightLabel : styles.labelActive), active && maroon && styles.maroonLabel]}>{label}</Text>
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
  // Home ("light"): smaller, quieter chips.
  lightChip: { minHeight: 30, paddingHorizontal: 12, paddingVertical: 3, borderRadius: 15, borderWidth: 0, backgroundColor: "#F3F1EC" }, // flat light-grey chips on the white Home page
  lightChipLabel: { fontSize: 13, color: colors.textSecondary },
  lightActive: { backgroundColor: colors.pillBg, borderColor: "#E2CB98" },
  chipPressed: { backgroundColor: colors.imageTile },
  label: { fontSize: 13, fontWeight: "500", color: colors.cardInk },
  labelActive: { color: colors.onPrimary, fontWeight: "600" },
  lightLabel: { color: colors.goldInk, fontWeight: "600" },
  // Optional maroon accent for the selected chip (Home).
  maroonActive: { backgroundColor: "#F8ECEA", borderColor: "#DDB2AD" },
  maroonLabel: { color: colors.checkoutCta },
});

export default memo(FilterChips);
