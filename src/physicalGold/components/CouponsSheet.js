import * as pgTheme from "../theme";
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// "Apply Coupon" bottom sheet — same content as the oxygold.ai web cart's
// coupons modal: a code input on top, then every available coupon with its
// offer, min. purchase, category, validity/countdown and an Apply button.

// Same calm palette as the checkout (ASKOXY.AI payment-screen colours).
const C = {
  purple: pgTheme.colors.primary,
  purpleTint: pgTheme.colors.primaryTint,
  navy: pgTheme.colors.text,
  navyMid: pgTheme.colors.textMuted,
  muted: pgTheme.colors.textMuted,
  border: pgTheme.colors.border,
  green: pgTheme.colors.primary, // savings/offer text in purple, not bright green
  greenBg: pgTheme.colors.primaryTint,
  red: pgTheme.colors.danger,
};
// Gold + maroon + cream look, same as Home and Checkout.
const MAROON = pgTheme.colors.checkoutCta;
const GOLD_LINE = "#E6C77E";
const GOLD_TINT = "#FFF4D9";
const GOLD_INK = "#8A5A00";
const CREAM = "#FFFBF2";
const SAVE_GREEN = "#17653D";
const COUPON_ICON = require("../../../assets/coupon-icon.png");

// Backend sends LocalDateTime without a zone — treat it as UTC, like the web.
export const parseCouponDate = (value) => {
  if (!value) return null;
  let str = String(value);
  if (str.includes("T") && !str.endsWith("Z") && !str.includes("+") && !str.slice(10).includes("-")) {
    str += "Z";
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
};

// Estimated saving on the given amount (the backend's apply call is final).
export const estimateCouponSaving = (coupon, amount) => {
  if (!coupon) return 0;
  if (coupon.discountType === "PERCENTAGE") {
    const val = (Number(amount || 0) * Number(coupon.discountValue || 0)) / 100;
    const cap = Number(coupon.maximumDiscountAmount || 0);
    return Math.round(cap > 0 ? Math.min(val, cap) : val);
  }
  return Number(coupon.discountValue || 0);
};

export const couponOfferText = (coupon) =>
  coupon?.description ||
  (coupon?.discountType === "PERCENTAGE"
    ? `Get ${coupon.discountValue}% OFF${
        coupon.maximumDiscountAmount
          ? ` up to ₹${Number(coupon.maximumDiscountAmount).toLocaleString("en-IN")}`
          : ""
      }`
    : `Save ₹${Number(coupon?.discountValue || 0).toLocaleString("en-IN")} with this code`);

const Countdown = ({ endDateTime }) => {
  const [label, setLabel] = useState("");
  useEffect(() => {
    const end = parseCouponDate(endDateTime);
    if (!end) return undefined;
    const tick = () => {
      const diff = end.getTime() - Date.now();
      if (diff <= 0) return setLabel("");
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      const p = (n) => String(n).padStart(2, "0");
      setLabel(d > 0 ? `${d}d ${p(h)}h ${p(m)}m` : `${p(h)}h ${p(m)}m ${p(s)}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endDateTime]);
  if (!label) return null;
  return (
    <View style={s.countdown}>
      <Ionicons name="time-outline" size={11} color={pgTheme.colors.danger} />
      <Text style={s.countdownText}>Ends in {label}</Text>
    </View>
  );
};

const CouponCard = ({ coupon, amount, applied, applying, onApply, onRemove }) => {
  const minAmount = Number(coupon.minimumOrderAmount || 0);
  const applicable = Number(amount || 0) >= minAmount;
  const validTill = parseCouponDate(coupon.endDateTime);
  const category =
    coupon.categoryName ||
    (coupon.applyTo === "CATEGORY" ? `Category #${coupon.categoryId}` : "All Products");
  const saving = estimateCouponSaving(coupon, amount);

  return (
    <View style={[s.card, applied && s.cardApplied, !applicable && s.cardDisabled]}>
      <View style={s.cardTop}>
        <View style={s.codeStub}>
          <Text style={s.codeText}>{coupon.code}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.cardName} numberOfLines={1}>
            {coupon.name || coupon.code}
          </Text>
          <Text style={s.offerText}>{couponOfferText(coupon)}</Text>
        </View>
      </View>

      {!!coupon.endDateTime && <Countdown endDateTime={coupon.endDateTime} />}

      <View style={s.metaRow}>
        <View style={s.metaItem}>
          <Ionicons name="cart-outline" size={12} color={C.muted} />
          <Text style={s.metaText}>
            Min. <Text style={s.metaBold}>₹{minAmount.toLocaleString("en-IN")}</Text>
          </Text>
        </View>
        <View style={s.metaItem}>
          <Ionicons name="layers-outline" size={12} color={C.muted} />
          <Text style={s.metaText}>
            On <Text style={s.metaBold}>{category}</Text>
          </Text>
        </View>
        {validTill && (
          <View style={s.metaItem}>
            <Ionicons name="calendar-outline" size={12} color={C.muted} />
            <Text style={s.metaText}>
              Till{" "}
              <Text style={s.metaBold}>
                {validTill.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
              </Text>
            </Text>
          </View>
        )}
      </View>

      <View style={s.cardBottom}>
        {applicable ? (
          <View style={s.saveRow}>
            {saving > 0 && <Ionicons name="checkmark-circle" size={14} color={SAVE_GREEN} />}
            <Text style={s.saveText}>
              {saving > 0 ? `You save ₹${saving.toLocaleString("en-IN")}` : ""}
            </Text>
          </View>
        ) : (
          <Text style={s.unlockText}>
            Add ₹{(minAmount - Number(amount || 0)).toLocaleString("en-IN")} more to unlock
          </Text>
        )}
        {applied ? (
          <TouchableOpacity accessibilityRole="button" style={[s.btn, s.btnApplied]} onPress={onRemove} activeOpacity={0.8}>
            <Ionicons name="checkmark-circle" size={14} color={pgTheme.colors.onPrimary} />
            <Text style={[s.btnText, s.btnTextOnColor]}>Applied</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity accessibilityRole="button"
            style={[s.btn, !applicable && s.btnDisabled]}
            onPress={() => onApply(coupon.code)}
            disabled={!applicable || applying}
            activeOpacity={0.8}
          >
            {applying ? (
              <ActivityIndicator size="small" color={pgTheme.colors.onCheckoutCta} />
            ) : (
              <Text style={[s.btnText, !applicable && s.btnTextDisabled]}>Apply</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const CouponsSheet = ({
  visible,
  onClose,
  coupons = [],
  loading = false,
  amount = 0,
  appliedCode,
  applyingCode,
  error,
  onApply,
  onRemove,
}) => {
  const insets = useSafeAreaInsets();
  const [input, setInput] = useState("");
  // Height of the on-screen keyboard. On Android the Modal window is
  // edge-to-edge, so it is not resized for the keyboard: lift the sheet
  // ourselves. iOS uses KeyboardAvoidingView padding instead.
  const [kbHeight, setKbHeight] = useState(0);

  useEffect(() => {
    if (!visible) {
      setKbHeight(0);
      return undefined;
    }
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvt, (e) => setKbHeight(e?.endCoordinates?.height || 0));
    const hideSub = Keyboard.addListener(hideEvt, () => setKbHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);
  const kbOpen = kbHeight > 0;
  const { height: winH } = useWindowDimensions();

  useEffect(() => {
    if (visible) setInput(appliedCode || "");
  }, [visible, appliedCode]);

  const typedIsApplied = !!appliedCode && input.trim().toUpperCase() === appliedCode;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            s.sheet,
            { paddingBottom: kbOpen ? 12 : insets.bottom + 12 },
            Platform.OS === "android" && kbOpen && {
              marginBottom: kbHeight,
              // keep the header + code input on screen above the keyboard
              maxHeight: Math.max(220, winH - kbHeight - insets.top - 16),
            },
          ]}
        >
          <View style={s.handle} />
          <View style={s.header}>
            <Image source={COUPON_ICON} style={s.headerIcon} resizeMode="contain" accessibilityIgnoresInvertColors />
            <View style={{ flex: 1 }}>
              <Text style={s.title}>Apply Coupon</Text>
              <Text style={s.subtitle}>Use a coupon code to get the best offer</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={24} color={C.navy} />
            </TouchableOpacity>
          </View>

          <View style={s.inputRow}>
            <Ionicons name="ticket-outline" size={18} color={GOLD_INK} style={{ marginLeft: 8 }} />
            <TextInput accessibilityLabel="Enter coupon code"
              style={s.input}
              placeholder="Enter coupon code"
              placeholderTextColor={C.muted}
              value={input}
              onChangeText={(t) => setInput(t.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => input.trim() && !typedIsApplied && onApply(input)}
            />
            {typedIsApplied ? (
              <TouchableOpacity accessibilityRole="button"
                style={[s.inputBtn, { backgroundColor: C.red }]}
                onPress={() => {
                  onRemove();
                  setInput("");
                }}
              >
                <Text style={[s.btnText, s.btnTextOnColor]}>REMOVE</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity accessibilityRole="button"
                style={[s.inputBtn, (!input.trim() || !!applyingCode) && { opacity: 0.45 }]}
                disabled={!input.trim() || !!applyingCode}
                onPress={() => onApply(input)}
              >
                {applyingCode && applyingCode === input.trim().toUpperCase() ? (
                  <ActivityIndicator size="small" color={pgTheme.colors.onCheckoutCta} />
                ) : (
                  <Text style={s.btnText}>APPLY</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
          {!!error && (
            <View style={s.errorRow}>
              <Ionicons name="alert-circle" size={14} color={C.red} />
              <Text style={s.errorText}>{error}</Text>
            </View>
          )}

          <Text style={s.listLabel}>Available Coupons</Text>
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingBottom: pgTheme.space.sm }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {loading ? (
              <ActivityIndicator color={C.purple} style={{ marginVertical: 30 }} />
            ) : coupons.length === 0 ? (
              <View style={s.empty}>
                <Ionicons name="pricetag-outline" size={34} color={pgTheme.colors.textDisabled} />
                <Text style={s.emptyText}>No coupons available right now</Text>
              </View>
            ) : (
              coupons.map((c) => (
                <CouponCard
                  key={c.id ?? c.code}
                  coupon={c}
                  amount={amount}
                  applied={appliedCode === c.code}
                  applying={applyingCode === c.code}
                  onApply={onApply}
                  onRemove={onRemove}
                />
              ))
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default CouponsSheet;

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: pgTheme.colors.overlay },
  sheet: {
    maxHeight: "88%",
    backgroundColor: pgTheme.colors.bg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: pgTheme.space.sm,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: pgTheme.colors.border,
    marginBottom: 10,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  headerIcon: { width: 52, height: 40 },
  title: { fontSize: pgTheme.type.heading.fontSize, fontWeight: "600", color: C.navy },
  subtitle: { fontSize: pgTheme.type.small.fontSize, color: C.muted, marginTop: 2 },

  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: GOLD_LINE,
    borderRadius: pgTheme.radius.md,
    padding: pgTheme.space.xs,
    backgroundColor: CREAM,
  },
  input: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === "ios" ? 10 : 6,
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: "700",
    letterSpacing: 1,
    color: C.navy,
  },
  inputBtn: {
    backgroundColor: MAROON,
    borderRadius: 10,
    paddingHorizontal: pgTheme.space.lg,
    paddingVertical: 10,
    minWidth: 76,
    alignItems: "center",
    justifyContent: "center",
  },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: pgTheme.space.sm },
  errorText: { flex: 1, fontSize: pgTheme.type.small.fontSize, fontWeight: "500", color: C.red },

  listLabel: {
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: "700",
    color: C.navyMid,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 18,
    marginBottom: 10,
  },

  card: {
    borderWidth: 1,
    borderColor: GOLD_LINE,
    borderLeftWidth: 4,
    borderLeftColor: MAROON,
    borderRadius: pgTheme.radius.lg,
    padding: 12,
    paddingLeft: 12,
    marginBottom: pgTheme.space.md,
    backgroundColor: CREAM,
  },
  cardApplied: { borderColor: SAVE_GREEN, borderLeftColor: SAVE_GREEN, backgroundColor: "#F1F8F3" },
  cardDisabled: { backgroundColor: pgTheme.colors.bgSubtle },
  cardTop: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.md },
  codeStub: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#C9A24D",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: pgTheme.space.sm,
    backgroundColor: GOLD_TINT,
    minWidth: 84,
    alignItems: "center",
  },
  codeText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "800", color: MAROON, letterSpacing: 1 },
  cardName: { fontSize: pgTheme.type.small.fontSize, fontWeight: "700", color: GOLD_INK, letterSpacing: 0.6, textTransform: "uppercase" },
  offerText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "700", color: C.navy, marginTop: 2, lineHeight: 18 },

  countdown: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: pgTheme.space.xs,
    marginTop: 10,
    paddingHorizontal: pgTheme.space.sm,
    paddingVertical: 3,
    borderRadius: 20,
    backgroundColor: pgTheme.colors.dangerTint,
    borderWidth: 1,
    borderColor: pgTheme.colors.dangerBorder,
  },
  countdownText: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "700", color: pgTheme.colors.danger },

  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: pgTheme.space.md, marginTop: 10 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.xs },
  metaText: { fontSize: pgTheme.type.caption.fontSize, color: C.muted },
  metaBold: { fontWeight: "600", color: C.navy },

  cardBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: pgTheme.space.md,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: GOLD_LINE,
    borderStyle: "dashed",
  },
  saveRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 4 },
  saveText: { flexShrink: 1, fontSize: pgTheme.type.small.fontSize, fontWeight: "700", color: SAVE_GREEN },
  unlockText: { flex: 1, fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: C.red },
  btn: {
    flexDirection: "row",
    gap: 5,
    backgroundColor: MAROON,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 9,
    minWidth: 86,
    alignItems: "center",
    justifyContent: "center",
  },
  btnApplied: { backgroundColor: SAVE_GREEN },
  btnDisabled: { backgroundColor: pgTheme.colors.divider },
  btnTextOnColor: { color: pgTheme.colors.onPrimary }, // on the green "Applied" / red "REMOVE" buttons
  btnText: { color: pgTheme.colors.onCheckoutCta, fontSize: pgTheme.type.small.fontSize, fontWeight: "700", letterSpacing: 0.5 },
  btnTextDisabled: { color: pgTheme.colors.textDisabled },

  empty: { alignItems: "center", paddingVertical: 30, gap: pgTheme.space.sm },
  emptyText: { fontSize: pgTheme.type.body.fontSize, color: C.muted, fontWeight: "500" },
});
