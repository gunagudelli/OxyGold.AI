import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, space, type } from "../theme";
import PgLayout from "./PgLayout";
import { premiumSurface } from "./premiumSurface";

export default function PgPolicyPage({ title, updated, icon, onBack, children }) {
  return (
    <PgLayout title={title} showBack onBack={onBack} hideLogo hideCart>
      <ScrollView style={styles.page} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.icon}>
            <Ionicons name={icon} size={23} color={colors.goldInk} importantForAccessibility="no" />
          </View>
          <View style={styles.heroCopy}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            {updated && <Text style={styles.updated}>{updated}</Text>}
          </View>
        </View>
        {children}
      </ScrollView>
    </PgLayout>
  );
}

export function PgPolicySection({ title, children, contact }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      {children && <Text style={styles.sectionText}>{children}</Text>}
      {contact}
    </View>
  );
}

export function PgPolicyContact({ name, children }) {
  return (
    <View style={styles.contact}>
      <Text style={styles.contactName}>{name}</Text>
      {React.Children.map(children, (line) => <Text selectable style={styles.contactLine}>{line}</Text>)}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.bgSubtle },
  scroll: { padding: space.lg, paddingBottom: space.xxl, gap: space.md },
  hero: {
    ...premiumSurface, flexDirection: "row", alignItems: "center",
    gap: space.md, padding: space.lg,
  },
  icon: {
    width: 50, height: 50, borderRadius: radius.lg, backgroundColor: colors.primaryTint,
    alignItems: "center", justifyContent: "center",
  },
  heroCopy: { flex: 1, gap: space.xs },
  title: { ...type.display, fontWeight: "700" },
  updated: { ...type.small, color: colors.textSecondary },
  section: { ...premiumSurface, padding: space.lg, gap: space.sm },
  sectionTitle: { ...type.title, fontWeight: "700" },
  sectionText: { ...type.body, color: colors.textSecondary, lineHeight: 22 },
  contact: {
    backgroundColor: colors.bgSubtle, borderRadius: radius.md,
    padding: space.md, gap: space.xs, marginTop: space.xs,
  },
  contactName: { ...type.bodyStrong },
  contactLine: { ...type.body, color: colors.textSecondary, lineHeight: 21 },
});
