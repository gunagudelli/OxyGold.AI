import * as pgTheme from "../theme";
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  ScrollView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useDispatch } from "react-redux";
import { setTokens } from "../../store/authSlice";
import { persistTokens } from "../../services/apiClient";
import { API_AUTH, API_ROLE } from "../../constants/api";

const C = {
  emerald: pgTheme.colors.primary,
  charcoal: pgTheme.colors.text,
  muted: pgTheme.colors.textMuted,
  border: pgTheme.colors.border,
  error: pgTheme.colors.danger,
};

const RESEND_SECONDS = 30;

// Reads a JSON body without crashing on an HTML/empty error page (e.g. a 502),
// so the user sees a friendly message instead of "JSON Parse error".
const readJson = async (res) => {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch (_) {
    return { message: res.ok ? undefined : "Server is busy right now. Please try again in a moment." };
  }
};

// ─── Half-screen login sheet ────────────────────────────────────────────────
// Shown in place of a full navigation to the Login screen whenever a guest
// taps something that needs an account (Add to Cart, Buy Now, Wishlist).
// Same phone+OTP flow as LoginScreen, but on success it calls onSuccess()
// instead of navigating anywhere, so the caller can resume the action that
// triggered the login in the first place.
const GuestLoginSheet = ({ visible, onClose, onSuccess, lightActions }) => {
  const dispatch = useDispatch();
  const [step, setStep] = useState("phone"); // 'phone' | 'otp'
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [mode, setMode] = useState("Login"); // tab the user picked: 'Login' | 'Register'
  const [authMode, setAuthMode] = useState("Login"); // 'Login' | 'Register' — whichever the send-OTP step succeeded with
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(""); // friendly hint when the other tab is needed
  const [resendIn, setResendIn] = useState(0); // seconds until "Resend OTP" is allowed
  const requestRef = useRef(0);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((r) => r - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const reset = () => {
    requestRef.current += 1;
    Keyboard.dismiss();
    setStep("phone");
    setPhone("");
    setOtp("");
    setSessionId("");
    setMode("Login");
    setAuthMode("Login");
    setError("");
    setNotice("");
    setResendIn(0);
    setLoading(false);
  };

  const backToPhone = () => {
    requestRef.current += 1;
    setStep("phone");
    setOtp("");
    setSessionId("");
    setError("");
    setResendIn(0);
    setLoading(false);
  };

  const switchMode = (next) => {
    if (loading || next === mode) return;
    setMode(next);
    setError("");
    setNotice("");
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  // Tries a single userType against the send-OTP endpoint, throwing on failure.
  const sendOtpAs = async (userType) => {
    const res = await fetch(API_AUTH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneNumber: phone,
        registrationType: "mobile",
        userType,
        userRole: "user",
        whatsappNumber: "",
      }),
    });
    const data = await readJson(res);
    if (!res.ok) {
      const error = new Error(data?.message || data?.error || "Failed to send OTP");
      error.status = res.status;
      throw error;
    }
    return data;
  };

  const handleSendOtp = async () => {
    setError("");
    setNotice("");
    if (!/^[6-9]\d{9}$/.test(phone) || /^(\d)\1{9}$/.test(phone)) {
      setError("Enter a valid 10-digit mobile number");
      return;
    }
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      // Send as the tab the user picked (same calls as the web Login and
      // Register pages). If they picked the wrong one, move them to the
      // right tab with a clear message instead of a raw server error.
      let data;
      const used = mode;
      try {
        data = await sendOtpAs(mode);
      } catch (firstError) {
        const msg = firstError?.message || "";
        if (mode === "Login") {
          // The server answers an unregistered number with messages like
          // "You are unable to login Please Register".
          const accountMissing = firstError?.status === 404 ||
            /user (is )?(not found|not registered)|user (does not|doesn't) exist|no account|account does not exist|please register|unable to login|not registered/i.test(msg);
          if (!accountMissing) throw firstError;
          if (requestId !== requestRef.current) return;
          setMode("Register");
          setNotice("This mobile number is not registered. Please proceed with registration.");
          return;
        }
        const alreadyRegistered = /already (registered|exists?)|user exists|please login|registered already/i.test(msg);
        if (!alreadyRegistered) throw firstError;
        if (requestId !== requestRef.current) return;
        setMode("Login");
        setNotice("This mobile number is already registered. Please log in using your existing account.");
        return;
      }
      if (requestId !== requestRef.current) return;
      const nextSessionId =
        data?.mobileOtpSessionId || data?.data?.mobileOtpSessionId || data?.result?.mobileOtpSessionId || "";
      if (!nextSessionId) throw new Error("We couldn't start OTP verification. Please try again.");
      setMode(used);
      setAuthMode(used);
      setSessionId(nextSessionId);
      setOtp("");
      setResendIn(RESEND_SECONDS);
      setStep("otp");
    } catch (err) {
      if (requestId === requestRef.current) setError(err.message || "Something went wrong. Please try again.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (loading || resendIn > 0) return;
    setError("");
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      const data = await sendOtpAs(authMode);
      if (requestId !== requestRef.current) return;
      const nextSessionId =
        data?.mobileOtpSessionId || data?.data?.mobileOtpSessionId || data?.result?.mobileOtpSessionId || "";
      if (!nextSessionId) throw new Error("We couldn't resend the OTP. Please try again.");
      setSessionId(nextSessionId);
      setOtp("");
      setResendIn(RESEND_SECONDS);
    } catch (err) {
      if (requestId === requestRef.current) setError(err.message || "Couldn't resend OTP. Please try again.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError("");
    if (otp.length < 6) {
      setError("Enter the 6-digit OTP");
      return;
    }
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      const res = await fetch(API_AUTH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phoneNumber: phone,
          registrationType: "mobile",
          userType: authMode,
          mobileOtpSessionId: sessionId,
          mobileOtpValue: otp,
          userRole: "user",
        }),
      });
      const data = await readJson(res);
      if (!res.ok) throw new Error(data?.message || data?.error || "Invalid OTP");
      if (requestId !== requestRef.current) return;

      const tokenPayload = data?.data?.accessToken
        ? {
            accessToken: data.data.accessToken,
            refreshToken: data.data.refreshToken,
            expiresIn: data.data.expiresIn,
            userId: data.data.userId ?? data.data.id ?? data?.userId ?? null,
            userPhone: phone,
            tokenType: data.data.tokenType || "Bearer",
          }
        : {
            accessToken:
              data?.token || data?.data?.token || data?.result?.token || data?.accessToken,
            userId: data?.data?.userId || data?.userId || null,
            userPhone: phone,
          };

      if (!tokenPayload.accessToken) throw new Error("Login failed. Please try again.");

      dispatch(setTokens(tokenPayload));
      await persistTokens(tokenPayload);

      // Assigns the "user" role for a brand-new account — a no-op for one
      // that already has it, so it's safe to call every time rather than
      // trying to detect new-vs-existing first.
      try {
        await fetch(API_ROLE, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenPayload.accessToken}`,
          },
          body: JSON.stringify({ role: "user" }),
        });
      } catch (_) {}

      reset();
      onSuccess?.();
    } catch (err) {
      if (requestId === requestRef.current) setError(err.message || "OTP verification failed. Please try again.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <TouchableOpacity accessibilityRole="button" style={s.overlayTap} activeOpacity={1} onPress={handleClose} />
          <View style={s.sheet}>
          <View style={s.grabber} />

          {/* Scrollable — a safety net so the button is always reachable by
              scrolling even on devices/keyboards where the automatic
              keyboard-avoidance doesn't fully clear it. */}
          <ScrollView
            style={s.sheetScroll}
            contentContainerStyle={s.sheetScrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            showsVerticalScrollIndicator={false}
          >
          <View style={s.headerRow}>
            <Text style={s.title}>
              {step === "otp" ? "Enter OTP" : mode === "Register" ? "Create your account" : "Login to continue"}
            </Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" onPress={handleClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={22} color={C.muted} />
            </TouchableOpacity>
          </View>

          <Text style={s.subtitle}>
            {step === "phone"
              ? mode === "Register"
                ? "New here? Register with your mobile number to start buying."
                : "Sign in to add items to your cart and checkout."
              : `OTP sent to +91 ${phone}`}
          </Text>

          {step === "phone" ? (
            <>
              <View style={s.tabs} accessibilityRole="tablist">
                {["Login", "Register"].map((m) => {
                  const active = mode === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={[s.tab, active && s.tabActive]}
                      onPress={() => switchMode(m)}
                      activeOpacity={0.85}
                    >
                      <Text style={[s.tabText, active && s.tabTextActive]} maxFontSizeMultiplier={1.3}>
                        {m}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={s.otpRow}>
                <View style={[s.inputRow, { flex: 1 }]}>
                  <Text style={s.prefix}>+91</Text>
                  <TextInput accessibilityLabel="10-digit mobile number"
                    style={s.input}
                    placeholder="10-digit mobile number"
                    keyboardType="number-pad"
                    maxLength={10}
                    value={phone}
                    onChangeText={(t) => setPhone(t.replace(/[^0-9]/g, ""))}
                    autoComplete="tel"
                    returnKeyType="done"
                    onSubmitEditing={handleSendOtp}
                    placeholderTextColor={C.muted}
                  />
                </View>
                <TouchableOpacity accessibilityRole="button"
                  style={[s.ctaInline, lightActions && s.lightCta, loading && { opacity: 0.7 }]}
                  onPress={handleSendOtp}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator color={lightActions ? pgTheme.colors.goldInk : pgTheme.colors.buyNowInk} />
                  ) : (
                    <Text style={[s.ctaInlineText, lightActions && s.lightCtaInk]}>Send OTP</Text>
                  )}
                </TouchableOpacity>
              </View>

              {!!notice && (
                <View style={s.noticeBox} accessibilityLiveRegion="polite">
                  <Ionicons name="information-circle" size={18} color={pgTheme.colors.primary} />
                  <Text style={s.noticeText}>{notice}</Text>
                </View>
              )}
              {!!error && <Text style={s.errorText}>{error}</Text>}
            </>
          ) : (
            <>
              {/* Field + button side by side — keeps this step short enough
                  that the button always stays above the keyboard, instead of
                  stacking (field, then error, then a full-width button) and
                  risking the button getting pushed out of view. */}
              <View style={s.otpRow}>
                <TextInput accessibilityLabel="6-digit OTP"
                  style={s.otpInput}
                  placeholder="6-digit OTP"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otp}
                  onChangeText={(t) => setOtp(t.replace(/[^0-9]/g, ""))}
                  placeholderTextColor={C.muted}
                  autoFocus
                  autoComplete="off"
                  textContentType="oneTimeCode"
                  importantForAutofill="no"
                  returnKeyType="done"
                  onSubmitEditing={handleVerifyOtp}
                />
                <TouchableOpacity accessibilityRole="button"
                  style={[s.ctaInline, lightActions && s.lightCta, loading && { opacity: 0.7 }]}
                  onPress={handleVerifyOtp}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator color={lightActions ? pgTheme.colors.goldInk : pgTheme.colors.buyNowInk} />
                  ) : (
                    <Text style={[s.ctaInlineText, lightActions && s.lightCtaInk]}>Verify</Text>
                  )}
                </TouchableOpacity>
              </View>

              {!!error && <Text style={s.errorText}>{error}</Text>}

              <View style={s.otpLinks}>
                <TouchableOpacity accessibilityRole="button" onPress={backToPhone} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={s.changeNumberText}>Change number</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ disabled: resendIn > 0 || loading }}
                  onPress={handleResendOtp}
                  disabled={resendIn > 0 || loading}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={[s.changeNumberText, (resendIn > 0 || loading) && s.resendWait]}>
                    {resendIn > 0 ? `Resend OTP in ${resendIn}s` : "Resend OTP"}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          )}
          </ScrollView>
          </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default GuestLoginSheet;

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: pgTheme.colors.overlay, justifyContent: "flex-end" },
  overlayTap: { ...StyleSheet.absoluteFillObject },
  sheet: {
    backgroundColor: pgTheme.colors.bg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: pgTheme.space.xl,
    maxHeight: "88%",
  },
  sheetScroll: { flexShrink: 1 },
  sheetScrollContent: { flexGrow: 1, paddingBottom: pgTheme.space.sm },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: pgTheme.colors.border,
    alignSelf: "center",
    marginBottom: pgTheme.space.lg,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: pgTheme.type.heading.fontSize, fontWeight: "600", color: C.charcoal },
  subtitle: { fontSize: pgTheme.type.body.fontSize, color: C.muted, marginTop: 6, marginBottom: 20, lineHeight: 18 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: pgTheme.radius.md,
    overflow: "hidden",
  },
  prefix: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: pgTheme.type.price.fontSize,
    fontWeight: "500",
    color: C.charcoal,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  input: { flex: 1, paddingHorizontal: pgTheme.space.md, paddingVertical: 14, fontSize: pgTheme.type.price.fontSize, color: C.charcoal },
  otpRow: { flexDirection: "row", gap: 10 },
  otpInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: pgTheme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: pgTheme.type.heading.fontSize,
    letterSpacing: 4,
    color: C.charcoal,
    textAlign: "center",
  },
  ctaInline: {
    backgroundColor: C.emerald,
    borderRadius: 10,
    height: 46,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaInlineText: { color: pgTheme.colors.onPrimary, fontSize: pgTheme.type.label.fontSize, fontWeight: "600" },
  lightCta: { backgroundColor: pgTheme.colors.offerBg },
  lightCtaInk: { color: pgTheme.colors.goldInk },
  errorText: { color: C.error, fontSize: pgTheme.type.small.fontSize, marginTop: 10 },
  otpLinks: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 14, gap: 12 },
  resendWait: { color: C.muted },
  noticeBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 12,
    padding: 10,
    borderRadius: pgTheme.radius.md,
    backgroundColor: pgTheme.colors.bgSubtle,
    borderWidth: 1,
    borderColor: C.border,
  },
  noticeText: { flex: 1, color: C.charcoal, fontSize: pgTheme.type.small.fontSize, lineHeight: 18 },
  tabs: {
    flexDirection: "row",
    backgroundColor: pgTheme.colors.bgSubtle,
    borderRadius: pgTheme.radius.md,
    padding: 4,
    marginBottom: 14,
  },
  tab: { flex: 1, minHeight: 38, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  tabActive: {
    backgroundColor: pgTheme.colors.bg,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tabText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: C.muted },
  tabTextActive: { color: C.charcoal, fontWeight: "600" },
  changeNumberText: { color: C.emerald, fontSize: pgTheme.type.body.fontSize, fontWeight: "500" },
});
