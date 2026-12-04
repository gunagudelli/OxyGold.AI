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

const PgTermsScreen = ({ navigation }) => {
  return (
    <PgLayout
      title="Terms & Conditions"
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
          <Text style={styles.mainTitle}>
            Terms & Conditions
          </Text>

          <Section title="1. Introduction">
            Welcome to our platform. By purchasing physical gold from our
            application, you agree to the following terms and conditions.
          </Section>

          <Section title="2. Product Information">
            • All gold products sold are 24K / 22K certified and sourced from
            trusted vendors.{"\n"}• Product weight, purity, and price details
            are clearly mentioned before purchase.{"\n"}• Prices are subject to
            change based on live market rates.
          </Section>

          <Section title="3. Pricing & Payment">
            • Gold prices are dynamic and may change at any time.{"\n"}• Final
            price will be confirmed at the time of order placement.{"\n"}•
            Payments can be made via supported payment methods (UPI, Card, Net
            Banking, etc.).{"\n"}• Applicable taxes (GST) will be included in
            the final amount.
          </Section>

          <Section title="4. Order Confirmation">
            • Once the payment is successful, your order will be confirmed.
            {"\n"}• You will receive an order confirmation via app notification
            or email.
          </Section>

          <Section title="5. Delivery">
            • Gold and silver will be delivered to your selected address.{"\n"}•
            Orders are delivered within 2–3 business days by our delivery
            partner.
          </Section>

          <Section title="6. Cancellation">
            • Orders cannot be cancelled once placed.
          </Section>

          <Section title="7. Returns & Refunds">
            • All gold and silver purchases are final — there are no returns
            or refunds.{"\n"}• If a payment fails but money is debited, it is
            automatically reversed by your bank or payment provider.
          </Section>

          <Section title="8. KYC & Compliance">
            • PAN verification may be required for purchases above ₹50,000.
            {"\n"}• Users must provide accurate personal details as per
            government regulations.
          </Section>

          <Section title="9. Risk Disclaimer">
            • Gold prices fluctuate based on market conditions.{"\n"}• The
            platform is not responsible for any loss due to price changes.
          </Section>

          <Section title="10. User Responsibilities">
            • Ensure correct delivery address and contact details.{"\n"}•
            Maintain confidentiality of account credentials.
          </Section>

          <Section title="11. Limitation of Liability">
            • The platform shall not be liable for any indirect or consequential
            losses.
          </Section>

          <Section title="12. Changes to Terms">
            • We reserve the right to update these terms at any time.{"\n"}•
            Continued use of the platform means acceptance of updated terms.
          </Section>

          <Section title="13. Contact">
            For any queries or support, please contact our support team.
          </Section>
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
  scroll: {
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: pgTheme.space.lg,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: C.card,
    borderRadius: pgTheme.radius.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: C.border,
  },
  mainTitle: {
    fontSize: pgTheme.type.heading.fontSize,
    fontWeight: "700",
    color: C.navy,
    marginBottom: 20,
    letterSpacing: -0.3,
    textAlign: "left",
  },
  section: {
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: "700",
    color: C.navy,
    marginBottom: pgTheme.space.sm,
    letterSpacing: 0.2,
  },
  sectionText: {
    fontSize: pgTheme.type.body.fontSize,
    lineHeight: 20,
    color: C.navyMid,
    fontWeight: "500",
  },
});

export default PgTermsScreen;
