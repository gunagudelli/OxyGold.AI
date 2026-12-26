import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ProductImage from "../ProductImage";
import SectionHeader from "./SectionHeader";
import GrandPrizeRibbon from "./GrandPrizeRibbon";
import { TEXT, UI, formatLongDate } from "./campaignUi";

const MEDAL = { 1: "#C9A227", 2: "#9CA3AF", 3: "#B4763C" };

// prizes: [{ key, rank, name, specs, deliveryDate, imageUri, productId }]
function PrizeList({ prizes, onViewProduct }) {
  if (!prizes || prizes.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionHeader eyebrow="What you can win" title={prizes.length === 1 ? "Lucky draw prize" : "Lucky draw prizes"} />
      {prizes.map((p) => (
        <View key={p.key} style={styles.card}>
          {Number(p.rank) === 1 ? (
            <View style={styles.mediaWrap}>
              <View style={[styles.media, styles.mediaGrand]}>
                <ProductImage uri={p.imageUri} style={styles.imgGrand} />
              </View>
              <GrandPrizeRibbon />
            </View>
          ) : (
            <View style={styles.media}>
              <ProductImage uri={p.imageUri} style={styles.img} />
              <View style={[styles.medal, { backgroundColor: MEDAL[p.rank] || UI.gold }]}>
                <Ionicons name="trophy" size={10} color="#FFFFFF" />
                <Text style={styles.medalText}>#{p.rank}</Text>
              </View>
            </View>
          )}
          <View style={styles.info}>
            <Text style={styles.rankLabel}>{p.rank === 1 ? "Grand prize" : `Rank ${p.rank} prize`}</Text>
            <Text style={styles.name} numberOfLines={2}>{p.name}</Text>
            {p.specs ? <Text style={styles.specs} numberOfLines={1}>{p.specs}</Text> : null}
            {p.deliveryDate ? (
              <View style={styles.deliveryRow}>
                <Ionicons name="cube-outline" size={12} color={UI.muted} />
                <Text style={styles.delivery}>Delivery by {formatLongDate(p.deliveryDate)}</Text>
              </View>
            ) : null}
            {p.productId != null && (
              <TouchableOpacity style={styles.link} onPress={() => onViewProduct(p)} hitSlop={8} activeOpacity={0.7}>
                <Text style={styles.linkText}>View product</Text>
                <Ionicons name="arrow-forward" size={12} color={UI.gold} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  card: { flexDirection: "row", gap: 14, alignItems: "center" },
  media: { width: 96, height: 96, borderRadius: 12, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: UI.soft },
  img: { width: 80, height: 80 },
  // Grand prize tile: same size; the photo sits below the ribbon so it isn't covered.
  mediaWrap: { width: 96, height: 96 },
  mediaGrand: { justifyContent: "flex-end", paddingBottom: 3 },
  imgGrand: { width: 74, height: 74 },
  medal: {
    position: "absolute",
    top: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  medalText: { fontSize: 11, fontWeight: "600", color: "#FFFFFF" },
  info: { flex: 1, gap: 3, justifyContent: "center" },
  rankLabel: { ...TEXT.eyebrow },
  name: { fontSize: 14, fontWeight: "600", lineHeight: 19, color: UI.ink },
  specs: { fontSize: 11, color: UI.body },
  deliveryRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  delivery: { fontSize: 11, color: UI.muted },
  link: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  linkText: { fontSize: 12, fontWeight: "600", color: UI.gold },
});

export default memo(PrizeList);
