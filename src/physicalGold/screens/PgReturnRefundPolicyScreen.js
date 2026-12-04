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

const PgReturnRefundPolicyScreen = ({ navigation }) => {
  return (
    <PgLayout
      title="Return & Refund Policy"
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
          <Text style={styles.mainTitle}>Return & Refund Policy</Text>
          <Text style={styles.updated}>Last Updated: October 2026</Text>

          <Section title="1. No Returns">
            Gold and silver prices change with the market every day, so all
            purchases of physical gold and silver are final. Once an order is
            placed, it cannot be returned or exchanged.
          </Section>

          <Section title="2. No Refunds">
            We do not offer refunds on any gold or silver purchase once the
            order is placed.
          </Section>

          <Section title="3. Failed Payments">
            If your payment fails but money is debited from your account, it
            is automatically reversed to your original payment method by
            your bank or payment provider.
          </Section>

          <Section title="4. Before You Buy">
            Please check the product, weight, purity, price and delivery
            address carefully before placing your order.
          </Section>

          <View style={[styles.section, { marginBottom: 0 }]}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>5. Contact Us</Text>
            <Text style={styles.sectionText}>
              For any questions about your order, contact us:
            </Text>
            <View style={styles.contactBox}>
              <Text style={styles.contactName}>OXYIDEAS TECHNOLOGIES PVT LTD</Text>
              <Text style={styles.contactLine}>Email: support@askoxy.ai</Text>
              <Text style={styles.contactLine}>Phone: +91 81432 71103</Text>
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

export default PgReturnRefundPolicyScreen;
