import * as pgTheme from "../theme";
import React from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import PgLayout from "../components/PgLayout";
import FadeSlideIn from "../components/FadeSlideIn";


const C = {
  bg: pgTheme.colors.bg,
  card: pgTheme.colors.bg,
  gold: pgTheme.colors.primary,
  goldLight: pgTheme.colors.bgSubtle,
  navy: pgTheme.colors.text,
  navyMid: pgTheme.colors.textMuted,
  navyLight: pgTheme.colors.textMuted,
  border: pgTheme.colors.border,
  divider: pgTheme.colors.divider,
};

const PgCancellationPolicyScreen = ({ navigation }) => {
  return (
    <PgLayout
      title="Cancellation Policy"
      showBack
      onBack={() => navigation.goBack()}
      hideLogo
      hideCart
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <FadeSlideIn>
        <View style={styles.card}>
          <Text style={styles.mainTitle}>Cancellation Policy</Text>
          <Text style={styles.updated}>Last Updated: October 2026</Text>

          <Section title="1. No Cancellation">
            Once an order is placed, it cannot be cancelled. Gold and silver
            are bought at the live market price at the time of your order,
            so every order is final.
          </Section>

          <Section title="2. Before You Place an Order">
            Please check the product, weight, purity, price and delivery
            address carefully before confirming your order.
          </Section>

          <View style={[styles.section, { marginBottom: 0 }]}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>3. Contact Us</Text>
            <Text style={styles.sectionText}>
              For any questions about your order:
            </Text>
            <View style={styles.contactBox}>
              <Text style={styles.contactName}>OXYKART TECHNOLOGIES PVT LTD</Text>
              <Text style={styles.contactLine}>Email: support@askoxy.ai</Text>
              <Text style={styles.contactLine}>Phone: +91 81432 71103</Text>
              <Text style={styles.contactLine}>Hours: Monday - Saturday, 9:00 AM - 6:00 PM IST</Text>
            </View>
          </View>
        </View>
        </FadeSlideIn>
      </ScrollView>
    </PgLayout>
  );
};

const Section = ({ title, children }) => (
  <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
    <Text style={styles.sectionText}>{children}</Text>
  </View>
);

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: pgTheme.space.lg, paddingTop: pgTheme.space.lg, paddingBottom: 40 },
  card: {
    backgroundColor: C.card,
    borderRadius: pgTheme.radius.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: C.border,
  },
  mainTitle: { fontSize: pgTheme.type.heading.fontSize, fontWeight: "600", color: C.navy, letterSpacing: -0.3 },
  updated: { fontSize: pgTheme.type.small.fontSize, color: C.navyLight, marginTop: pgTheme.space.xs, marginBottom: 18 },
  section: { marginBottom: 18 },
  sectionTitle: { fontSize: pgTheme.type.label.fontSize, fontWeight: "700", color: C.navy, marginBottom: pgTheme.space.sm, letterSpacing: 0.2 },
  sectionText: { fontSize: pgTheme.type.body.fontSize, lineHeight: 20, color: C.navyMid, fontWeight: "500" },
  contactBox: {
    marginTop: 10, padding: pgTheme.space.md, backgroundColor: C.goldLight, borderRadius: pgTheme.radius.md,
    borderWidth: 1, borderColor: C.border,
  },
  contactName: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: C.navy, marginBottom: pgTheme.space.xs },
  contactLine: { fontSize: pgTheme.type.body.fontSize, color: C.navyMid, lineHeight: 19 },
});

export default PgCancellationPolicyScreen;
