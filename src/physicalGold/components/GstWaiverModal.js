import * as pgTheme from "../theme";
import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, Modal } from "react-native";
import { Ionicons } from "@expo/vector-icons";

// ─── "100% GST Paid by OXYGOLD.AI" popup ────────────────────────────────────
// When the backend returns a discount, it's the GST being waived — this
// tells the customer their net tax is ₹0. Coloured header band + gift icon,
// then a short message, a three-row breakdown and one button. Gold gets a
// warm gold theme, Silver a charcoal one. Silver also has zero making charges, so
// its popup says "Zero Making Charges + 100% GST" and adds a Making row.
const THEMES = {
  gold: { header: pgTheme.colors.chrome, accent: pgTheme.colors.brandGold, soft: pgTheme.colors.warningTint },
  silver: { header: pgTheme.colors.silverInk, accent: pgTheme.colors.primary, soft: pgTheme.colors.primaryTint },
};
const GREEN = pgTheme.colors.success;
const fmt2 = (n) =>
  Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Breakdown rows match the web popup: Base Price, GST, Making Charges,
// Total Amount, GST Waiver Discount, Final Amount.
const GstWaiverModal = ({
  visible, onClose, isSilver, gstPercentage, gstAmount, waiverAmount, makingCharges,
  basePrice, totalAmount, finalAmount,
}) => {
  const t = isSilver ? THEMES.silver : THEMES.gold;
  const metalName = isSilver ? "Silver" : "Gold";
  // GST on bullion is a flat 3%; fall back to it when the caller doesn't
  // have the rate (e.g. cart totals only carry the discount amount).
  const gstPct = Number(gstPercentage) > 0 ? Number(gstPercentage) : 3;
  const gst = gstAmount || waiverAmount;
  const saved = waiverAmount || gstAmount;
  // Display only — figures come from the cart's own totals. A mixed cart
  // (gold + silver) gets the waiver on the silver part only, so GST left to
  // pay is what the waiver doesn't cover, and making charges are whatever the
  // cart actually has (gold items carry them).
  const making = Math.max(0, Number(makingCharges) || 0);
  const gstToPay = Math.max(0, Math.round((Number(gst || 0) - Number(saved || 0)) * 100) / 100);
  const fullyCovered = gstToPay === 0 && making === 0;
  const base = Math.max(0, Number(basePrice) || 0);
  const total = Number(totalAmount) > 0
    ? Number(totalAmount)
    : Math.round((base + Number(gst || 0) + making) * 100) / 100;
  const final = Number(finalAmount) > 0
    ? Number(finalAmount)
    : Math.max(0, Math.round((total - Number(saved || 0)) * 100) / 100);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />

        <View style={s.card} accessibilityViewIsModal>
          {/* Header band */}
          <View style={[s.header, { backgroundColor: t.header }]}>
            <TouchableOpacity accessibilityRole="button"
              style={s.close}
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={18} color={pgTheme.colors.onPrimary} />
            </TouchableOpacity>
            <View style={s.iconCircle}>
              <Ionicons name="gift" size={30} color={t.accent} />
            </View>
          </View>

          <View style={s.body}>
            <Text style={s.title}>Congratulations! 🎉</Text>
            <Text style={s.saved}>You saved ₹{fmt2(saved)} on GST</Text>
            {isSilver && !fullyCovered ? (
              <Text style={s.message}>
                OXYGOLD.AI covers GST on the{" "}
                <Text style={[s.metal, { color: t.accent }]}>{metalName} items</Text> in your order
              </Text>
            ) : isSilver ? (
              <Text style={s.message}>
                <Text style={[s.metal, { color: t.accent }]}>Zero Making Charges + 100% GST</Text>
                {" "}Covered by OXYGOLD.AI on your{" "}
                <Text style={[s.metal, { color: t.accent }]}>{metalName} Purchase</Text>
              </Text>
            ) : (
              <Text style={s.message}>
                OXYGOLD.AI pays 100% GST on your{" "}
                <Text style={[s.metal, { color: t.accent }]}>{metalName} Purchase</Text>
              </Text>
            )}

            <View style={[s.breakdown, { backgroundColor: t.soft }]}>
              <View style={s.row}>
                <Text style={s.rowLabel}>Base Price</Text>
                <Text style={s.rowValue}>₹{fmt2(base)}</Text>
              </View>
              <View style={s.row}>
                <Text style={s.rowLabel}>GST ({gstPct}%)</Text>
                <Text style={s.rowValue}>₹{fmt2(gst)}</Text>
              </View>
              <View style={s.row}>
                <Text style={s.rowLabel}>Making Charges</Text>
                {making > 0 || !isSilver ? (
                  <Text style={s.rowValue}>₹{fmt2(making)}</Text>
                ) : (
                  <Text style={s.waiverLabel}>₹0 (FREE)</Text>
                )}
              </View>
              <View style={s.divider} />
              <View style={s.row}>
                <Text style={s.totalLabel}>Total Amount</Text>
                <Text style={s.totalLabel}>₹{fmt2(total)}</Text>
              </View>
              {Number(saved) > 0 && (
                <View style={s.waiverPill}>
                  <Text style={s.waiverPillText}>GST Waiver Discount</Text>
                  <Text style={s.waiverPillText}>-₹{fmt2(saved)}</Text>
                </View>
              )}
              <View style={s.divider} />
              <View style={s.row}>
                <Text style={s.payLabel}>Final Amount</Text>
                <Text style={s.payValue}>₹{fmt2(final)}</Text>
              </View>
            </View>

            <TouchableOpacity accessibilityRole="button" onPress={onClose} activeOpacity={0.85} style={s.ctaWrap}>
              <View style={s.cta}>
                <Text style={s.ctaText}>Awesome, Got it</Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* On top of the card content; touches pass through. */}

        </View>
      </View>
    </Modal>
  );
};

export default GstWaiverModal;

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: pgTheme.colors.overlay,
    alignItems: "center",
    justifyContent: "center",
    padding: pgTheme.space.xl,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: pgTheme.colors.bg,
    borderRadius: 22,
    overflow: "hidden",
  },
  header: { height: 96, alignItems: "center", justifyContent: "flex-end" },
  // Confetti layer covers the whole card, centred on the gift icon.
  close: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: pgTheme.colors.onDarkBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  // Icon sits half on the header band, half on the white body.
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: pgTheme.colors.bg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: -32,
  },
  body: { paddingHorizontal: 22, paddingTop: 42, paddingBottom: 20, alignItems: "center" },
  title: { fontSize: pgTheme.type.priceLarge.fontSize, fontWeight: "600", color: pgTheme.colors.text, textAlign: "center" },
  saved: { marginTop: 6, fontSize: pgTheme.type.title.fontSize, fontWeight: "700", color: GREEN, textAlign: "center" },
  message: { marginTop: pgTheme.space.sm, fontSize: pgTheme.type.body.fontSize, lineHeight: 19, color: pgTheme.colors.textNeutral, textAlign: "center" },
  metal: { fontWeight: "700" },
  breakdown: {
    alignSelf: "stretch",
    marginTop: 18,
    marginBottom: 20,
    borderRadius: 14,
    paddingHorizontal: pgTheme.space.lg,
    paddingVertical: 14,
    gap: 9,
  },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowLabel: { fontSize: pgTheme.type.body.fontSize, color: pgTheme.colors.textNeutral },
  rowValue: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: pgTheme.colors.text },
  waiverLabel: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: GREEN },
  divider: { height: 1, backgroundColor: pgTheme.colors.goldWash },
  totalLabel: { fontSize: pgTheme.type.body.fontSize, fontWeight: "700", color: pgTheme.colors.text },
  waiverPill: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    backgroundColor: pgTheme.colors.successTint, borderWidth: 1, borderColor: pgTheme.colors.successBorder,
    borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7,
  },
  waiverPillText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "700", color: GREEN },
  payLabel: { fontSize: pgTheme.type.label.fontSize, fontWeight: "700", color: pgTheme.colors.text },
  payValue: { fontSize: pgTheme.type.title.fontSize, fontWeight: "700", color: GREEN },
  ctaWrap: { alignSelf: "stretch", borderRadius: 14, overflow: "hidden" },
  cta: { paddingVertical: 14, alignItems: "center", backgroundColor: pgTheme.colors.cta },
  ctaText: { color: pgTheme.colors.onCta, fontSize: pgTheme.type.price.fontSize, fontWeight: "600" },
});
