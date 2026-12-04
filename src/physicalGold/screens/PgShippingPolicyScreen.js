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

const PgShippingPolicyScreen = ({ navigation }) => {
  return (
    <PgLayout
      title="Shipping Policy"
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
          <Text style={styles.mainTitle}>Shipping Policy</Text>
          <Text style={styles.updated}>Last Updated: October 2026</Text>

          <Section title="1. Shipping Coverage">
            We deliver gold and silver products across India.
          </Section>

          <Section title="2. Delivery Time">
            Orders are delivered within 2–3 business days.
          </Section>

          <Section title="3. Delivery Fee">
            The delivery fee, if any, is shown in your order summary at
            checkout before you pay.
          </Section>

          <Section title="4. Our Delivery Partner">
            Our trusted delivery partner will deliver your order safely to
            your doorstep.
          </Section>

          <Section title="5. Order Processing">
            Orders are processed after payment confirmation. You will
            receive updates via SMS and email once your order is on its way.
          </Section>

          <Section title="6. Delivery Requirements">
            • Signature required upon delivery{"\n"}• Valid ID proof must be
            presented{"\n"}• Recipient must match the order details
          </Section>

          <Section title="7. Tracking Your Order">
            You can track your order from the "My Orders" section in the
            app. For any delivery queries, contact our customer support team.
          </Section>

          <View style={[styles.section, { marginBottom: 0 }]}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>8. Contact Us</Text>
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

export default PgShippingPolicyScreen;
