import * as pgTheme from "../theme";
import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import PgLayout from "../components/PgLayout";
import { premiumSurface } from "../components/premiumSurface";


const C = {
  gold: pgTheme.colors.primary,
  navy: pgTheme.colors.text,
  navyMid: pgTheme.colors.textMuted,
  navyLight: pgTheme.colors.textMuted,
  divider: pgTheme.colors.divider,
};

const FAQS = [
  {
    question: "Is your gold jewellery BIS hallmarked?",
    answer: "Yes, all our gold jewellery is BIS hallmarked and comes with proper certification. We guarantee 22K purity on all our products.",
  },
  {
    question: "What is your delivery time?",
    answer: "We deliver within 2-3 business days for metro cities and 3-5 business days for other locations. All shipments are fully insured.",
  },
  {
    question: "Do you offer free shipping?",
    answer: "Yes, we offer complimentary shipping on all orders above ₹50,000 and deliveries within a 3 km radius. For all other orders, shipping charges are calculated based on the delivery distance and displayed at checkout.",
  },
  {
    question: "How do I track my order?",
    answer: "Once your order is shipped, you will receive a tracking number via email and SMS. You can use this to track your order on our website or the courier partner's website.",
  },
  {
    question: "What payment methods do you accept?",
    answer: "All orders are prepaid only. We accept UPI, credit/debit cards, net banking, and OxyGold Wallet. Cash on Delivery (COD) is not available. All transactions are secured with SSL encryption.",
  },
  {
    question: "Can I cancel my order or request a refund?",
    answer: "All gold and silver purchases are final once confirmed. We do not offer order cancellations, refunds, or Cash on Delivery (COD).",
  },
  {
    question: "Can I customize jewellery?",
    answer: "Yes, we offer customization services. Please contact our customer support team with your requirements, and we'll help you create your perfect piece.",
  },
  {
    question: "What if I receive a damaged product?",
    answer: "If you receive a damaged or defective product, please contact us immediately with photos and an unboxing video. We will verify and arrange for an immediate replacement at no additional cost.",
  },
  {
    question: "How is the gold price calculated?",
    answer: "Our prices are based on current gold rates plus making charges and GST. Prices are updated regularly to reflect market rates.",
  },
  {
    question: "Do you provide certificates with jewellery?",
    answer: "Yes, all our products come with BIS hallmark certificates and detailed invoices. For diamond jewellery, we also provide diamond certificates.",
  },
];

const FAQItem = ({ item, open, onToggle }) => (
  <View style={[styles.faqCard, open && styles.faqCardOpen]}>
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      style={styles.faqHead}
      onPress={onToggle}
      activeOpacity={0.75}
    >
      <Text style={styles.faqQuestion}>{item.question}</Text>
      <View style={styles.chevron}>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={17} color={C.gold} />
      </View>
    </TouchableOpacity>
    {open && (
      <View style={styles.faqBody}>
        <Text style={styles.faqAnswer}>{item.answer}</Text>
      </View>
    )}
  </View>
);

const PgFAQScreen = ({ navigation }) => {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <PgLayout title="FAQs" showBack onBack={() => navigation.goBack()} hideLogo hideCart>
      <ScrollView
        style={styles.page}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Ionicons name="help-circle-outline" size={23} color={pgTheme.colors.goldInk} />
          </View>
          <View style={styles.heroCopy}>
            <Text accessibilityRole="header" style={styles.mainTitle}>Frequently Asked Questions</Text>
            <Text style={styles.subtitle}>Find answers to common questions about our products and services</Text>
          </View>
        </View>

        {FAQS.map((item, i) => (
          <FAQItem
            key={item.question}
            item={item}
            open={openIndex === i}
            onToggle={() => setOpenIndex(openIndex === i ? null : i)}
          />
        ))}

        <View style={styles.helpBox}>
          <Text style={styles.helpTitle}>Still have questions?</Text>
          <Text style={styles.helpText}>
            Our customer support team is here to help you with any queries.
          </Text>
          <Text style={styles.helpLine}><Text style={styles.helpLabel}>Email: </Text>support@oxygold.ai</Text>
          <Text style={styles.helpLine}><Text style={styles.helpLabel}>Phone: </Text>+91 81432 71103</Text>
          <Text style={styles.helpLine}><Text style={styles.helpLabel}>Hours: </Text>Monday - Saturday, 9:30 AM - 7:30 PM IST</Text>
        </View>
      </ScrollView>
    </PgLayout>
  );
};

const styles = StyleSheet.create({
  page: { backgroundColor: pgTheme.colors.bgSubtle },
  scroll: { padding: pgTheme.space.lg, paddingBottom: pgTheme.space.xxl, gap: pgTheme.space.md },
  hero: {
    ...premiumSurface, flexDirection: "row", alignItems: "center",
    padding: pgTheme.space.lg, gap: pgTheme.space.md,
  },
  heroIcon: {
    width: 48, height: 48, backgroundColor: pgTheme.colors.primaryTint,
    borderRadius: pgTheme.radius.lg, alignItems: "center", justifyContent: "center",
  },
  heroCopy: { flex: 1, gap: pgTheme.space.xs },
  mainTitle: { ...pgTheme.type.heading, fontWeight: "700" },
  subtitle: { ...pgTheme.type.body, color: C.navyLight, lineHeight: 20 },

  faqCard: { ...premiumSurface },
  faqCardOpen: { borderColor: pgTheme.colors.primaryBorder },
  faqHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: pgTheme.space.md, gap: pgTheme.space.md },
  chevron: {
    width: 32, height: 32, backgroundColor: pgTheme.colors.primaryTint,
    borderRadius: pgTheme.radius.pill, alignItems: "center", justifyContent: "center",
  },
  faqQuestion: { flex: 1, fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: C.navy, lineHeight: 19 },
  faqBody: { padding: pgTheme.space.md, borderTopWidth: 1, borderTopColor: C.divider },
  faqAnswer: { ...pgTheme.type.body, color: C.navyMid, lineHeight: 22 },

  helpBox: {
    ...premiumSurface, padding: pgTheme.space.lg,
  },
  helpTitle: { fontSize: pgTheme.type.price.fontSize, fontWeight: "600", color: C.navy, marginBottom: 6 },
  helpText: { fontSize: pgTheme.type.body.fontSize, color: C.navyMid, lineHeight: 19, marginBottom: 10 },
  helpLine: { fontSize: pgTheme.type.body.fontSize, color: C.navyMid, lineHeight: 21 },
  helpLabel: { fontWeight: "700", color: C.navy },
});

export default PgFAQScreen;
