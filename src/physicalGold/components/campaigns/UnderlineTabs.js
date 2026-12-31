import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useReduceMotion } from "./luckyFx";
import { colors } from "../../theme";

// Compact underline tabs shared by Home's Lucky Draw section and the Campaigns
// screen: label + optional muted count; a line slides to the selected tab
// (native driver: translateX + scaleX on a 1px bar). Scrolls sideways when the
// labels don't fit. Display only.
//
// items: [{ key, label, count?, dot? }]
// countChips: counts sit in small pills (champagne on the selected tab); same
// padding either way, so switching tabs never shifts the row.
export default function UnderlineTabs({ items, value, onChange, style, lineColor = LD_TABS.line, countChips = false }) {
  const reduced = useReduceMotion();
  const [layouts, setLayouts] = useState({});
  const x = useRef(new Animated.Value(0)).current;
  const w = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const target = layouts[value];

  useEffect(() => {
    if (!target) return;
    const toX = target.x + target.width / 2 - 0.5;
    if (!placed.current || reduced) {
      placed.current = true;
      x.setValue(toX);
      w.setValue(target.width);
      return;
    }
    const cfg = { duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true };
    Animated.parallel([
      Animated.timing(x, { toValue: toX, ...cfg }),
      Animated.timing(w, { toValue: target.width, ...cfg }),
    ]).start();
  }, [target, reduced, x, w]);

  return (
    <View style={[styles.bar, style]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="tablist">
        {items.map((it) => {
          const on = it.key === value;
          return (
            <TouchableOpacity
              key={it.key}
              style={styles.tab}
              activeOpacity={0.6}
              onPress={() => onChange(it.key)}
              onLayout={(e) => {
                const { x: lx, width } = e.nativeEvent.layout;
                setLayouts((prev) =>
                  prev[it.key]?.x === lx && prev[it.key]?.width === width ? prev : { ...prev, [it.key]: { x: lx, width } },
                );
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={it.count != null ? `${it.label}, ${it.count}` : it.label}
            >
              {it.dot ? <View style={[styles.dot, { backgroundColor: it.dot }]} /> : null}
              <Text style={[styles.text, on && styles.textOn]} numberOfLines={1}>
                {it.label}
              </Text>
              {it.count != null && countChips ? (
                <View style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{it.count}</Text>
                </View>
              ) : it.count != null ? (
                <Text style={[styles.count, on && styles.countOn]}>{it.count}</Text>
              ) : null}
            </TouchableOpacity>
          );
        })}
        {target ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.line, { backgroundColor: lineColor, transform: [{ translateX: x }, { scaleX: w }] }]}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

export const LD_TABS = { title: "#30271D", muted: "#786A58", line: "#17653D", rule: "#E6DCCB" };

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: LD_TABS.rule },
  row: { gap: 22 },
  tab: { flexDirection: "row", alignItems: "center", gap: 5, paddingTop: 6, paddingBottom: 10 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontSize: 14, fontWeight: "600", color: LD_TABS.muted },
  textOn: { fontWeight: "700", color: LD_TABS.title },
  count: { fontSize: 12, fontWeight: "700", color: LD_TABS.muted, fontVariant: ["tabular-nums"] },
  countOn: { color: LD_TABS.title },
  chip: { minWidth: 20, paddingHorizontal: 6, height: 18, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#F4EFE6" },
  chipOn: { backgroundColor: colors.pillBg },
  chipText: { fontSize: 11, fontWeight: "600", color: LD_TABS.muted, fontVariant: ["tabular-nums"] },
  chipTextOn: { color: colors.pillInk },
  line: { position: "absolute", left: 0, bottom: 0, width: 1, height: 2.5, borderRadius: 1 },
});
