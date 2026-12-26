import React, { memo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, layout, space } from "../theme";
import { BENEFITS, IBJA_CERTIFICATE_URL, openInfoLink } from "./HomeTrustSections";

const LINKS = [
  // { title: "About OXYGOLD.AI", route: "PgAbout" },
  // { title: "Help & support", route: "PgSupport" },
  // { title: "Policies", route: "PgLegal" },
];

/**
 * Light footer band for Home and category pages: trust points (Home only),
 * the IBJA certificate link, and plain text links — no stacked cards.
 */
function HomeFooter({ onNavigate, showTrust = true }) {
  return (
    <View style={styles.band}>
      {showTrust && (
        <>
          <View style={styles.trustRow} accessible accessibilityLabel={BENEFITS.map((b) => b.title).join(", ")}>
            {BENEFITS.map(({ icon, title }) => (
              <View key={title} style={styles.trustItem}>
                <Ionicons name={icon} size={18} color={colors.goldText} importantForAccessibility="no" />
                <Text style={styles.trustLabel} numberOfLines={2}>{title}</Text>
              </View>
            ))}
          </View>

          <Pressable
            accessibilityRole="link"
            accessibilityLabel="IBJA Platinum Partner, view certificate"
            onPress={() => openInfoLink(IBJA_CERTIFICATE_URL)}
            style={({ pressed }) => [styles.ibja, pressed && styles.pressed]}
          >
            <Image source={require("../../../assets/ibja-partner.png")} style={styles.ibjaLogo} resizeMode="contain" />
            <View style={styles.ibjaCopy}>
              <Text style={styles.ibjaTitle}>IBJA Platinum Partner</Text>
              <Text style={styles.ibjaLink}>View certificate</Text>
            </View>
            <Ionicons name="open-outline" size={16} color={colors.cardMuted} importantForAccessibility="no" />
          </Pressable>
        </>
      )}

      <View style={[styles.links, !showTrust && styles.linksFirst]}>
        {LINKS.map(({ title, route }, index) => (
          <Pressable
            key={route}
            accessibilityRole="button"
            accessibilityLabel={title}
            onPress={() => onNavigate(route)}
            style={({ pressed }) => [styles.linkRow, index > 0 && styles.linkDivider, pressed && styles.pressed]}
          >
            <Text style={styles.linkText}>{title}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.cardMuted} importantForAccessibility="no" />
          </Pressable>
        ))}
      </View>

      <Text style={styles.tagline}>Pure, certified metal delivered safely to your door.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    marginTop: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.xl,
    paddingHorizontal: layout.gutter,
    backgroundColor: colors.footerBand,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.cardBorder,
  },
  trustRow: { flexDirection: "row", justifyContent: "space-between", gap: space.sm },
  trustItem: { flex: 1, alignItems: "center", gap: 6 },
  trustLabel: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: colors.cardInk, textAlign: "center" },
  ibja: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: layout.touchTarget,
    marginTop: space.lg,
    paddingVertical: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.cardBorder,
  },
  ibjaLogo: { width: 40, height: 40 },
  ibjaCopy: { flex: 1 },
  ibjaTitle: { fontSize: 14, fontWeight: "500", color: colors.cardInk },
  ibjaLink: { fontSize: 12, color: colors.goldText, marginTop: 2 },
  links: {
    marginTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.cardBorder,
  },
  linksFirst: { marginTop: 0, borderTopWidth: 0 },
  linkRow: {
    minHeight: layout.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  linkDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.cardBorder },
  linkText: { fontSize: 14, fontWeight: "500", color: colors.cardInk },
  pressed: { opacity: 0.6 },
  tagline: { marginTop: space.lg, fontSize: 12, lineHeight: 16, color: colors.cardMuted, textAlign: "center" },
});

export default memo(HomeFooter);
