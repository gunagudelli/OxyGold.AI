import * as pgTheme from "../theme";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  TextInput,
  Image,
  ScrollView,
  RefreshControl,
  Linking,
  Pressable,
  Keyboard,
  Platform,
  Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { useSelector } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { selectUserId } from "../../store/authSlice";
import {
  getWalletBalance,
  getWalletTransactions,
  uploadWalletDocument,
  readBankTransferImage,
  saveWalletUtrDetails,
  fetchWalletUtrDetails,
} from "../api/physicalGoldApi";
import PgLayout from "../components/PgLayout";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import { logger } from "../../utils/logger";

// Same account the website shows under "Bank transfer details".
const BANK_DETAILS = [
  { label: "Account name", value: "OXYIDEAS PARTNERS LLP" },
  { label: "Account number", value: "000805025980" },
  { label: "Bank", value: "ICICI BANK LIMITED" },
  { label: "IFSC", value: "ICIC0000183" },
];

// Company UPI QR (ICICI eazypay, same account holder as the bank details).
const UPI_QR = require("../../../assets/wallet-upi-qr.png");
// "Pay with UPI app" button: hidden for now (scan the QR instead).
const SHOW_UPI_APP_BUTTON = false;
const UPI_ID = "MSOXYIDEASPARTNERSLLP.eazypay@icici";
const UPI_PAYEE = "M/S.OXYIDEAS PARTNERS LLP";
const UPI_URI =
  "upi://pay?pa=MSOXYIDEASPARTNERSLLP.eazypay@icici&pn=M/S.OXYIDEAS%20PARTNERS%20LLP&tr=EZYS7702795895&cu=INR&mc=6012";

const HOW_IT_WORKS = [
  {
    title: "Pay OXYGOLD by UPI QR or bank transfer",
    text: "Scan the UPI QR with any UPI app, or send the amount via NEFT, RTGS or IMPS to the ICICI Bank account listed under Bank transfer.",
  },
  {
    title: "Submit UTR & payment proof",
    text: "Enter the exact transaction amount, transaction date, and UTR number, then upload your payment receipt or screenshot.",
  },
  {
    title: "Verification & approval",
    text: "Our verification team reviews your UTR submission. You can track its status (Pending, Approved, or Rejected) in Bank transfer history.",
  },
  {
    title: "Pay at checkout with 0% extra fee",
    text: "Once approved, the amount is credited to your Wallet Balance and can be used at checkout without the 2% online payment fee.",
  },
];

// Add-money progress: Pay → Upload proof → Get balance (moves on as the user goes).
const PROGRESS = ["Pay", "Upload proof", "Get balance"];
const STEP_DONE = "#17653D"; // green tick
const STEP_NOW = "#B8860B"; // gold: the step to do now

// Numbered circle for a step card: green tick when done, gold when current, grey later.
function StepBadge({ n, active }) {
  const done = n < active;
  const now = n === active;
  return (
    <View style={[styles.badge, done && { backgroundColor: STEP_DONE, borderColor: STEP_DONE }, now && { backgroundColor: STEP_NOW, borderColor: STEP_NOW }]}>
      {done ? (
        <Ionicons name="checkmark" size={15} color="#FFFFFF" />
      ) : (
        <Text style={[styles.badgeText, now && { color: "#FFFFFF" }]}>{n}</Text>
      )}
    </View>
  );
}

// Balance card: deep maroon with champagne text (lighter than the old near-black).
const BALANCE_BG = [pgTheme.colors.headerSoft, pgTheme.colors.headerSoft]; // flat soft brown, same as the header (no gradient)
const CHAMPAGNE = "#F3DDB0";

const EMPTY_FORM = { transactionAmount: "", transactionDate: "", utrNumber: "", comments: "", file: null };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const round2 = (n) => Math.round(n * 100) / 100;
const formatINR = (amount) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    Number(amount) || 0,
  );
const pad = (n) => String(n).padStart(2, "0");
const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const formatYmd = (ymd) => {
  const [y, m, d] = String(ymd || "").split("-").map(Number);
  return y && m && d ? `${pad(d)} ${MONTHS[m - 1]} ${y}` : "";
};
const formatDateOnly = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value || "—");
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

// Same reading of getUerUtrDetail as the website: the approved amount is the
// wallet balance (falls back to getWallet), the list is the verification history.
const readUtrResponse = (utrRes) => {
  const rawTx = utrRes?.transactionAmount ?? utrRes?.data?.transactionAmount;
  const tx = Number(rawTx);
  const history =
    utrRes?.walletApprovalResponseList ??
    utrRes?.data?.walletApprovalResponseList ??
    utrRes?.data?.content ??
    utrRes?.content ??
    (Array.isArray(utrRes?.data) ? utrRes.data : Array.isArray(utrRes) ? utrRes : []);
  return {
    balance: rawTx !== undefined && rawTx !== null && Number.isFinite(tx) ? round2(tx) : null,
    history: Array.isArray(history) ? history : [],
  };
};

const statusOf = (entry) => {
  const raw = String(
    entry.walletStatus ?? entry.status ?? entry.approvalStatus ?? entry.utrStatus ?? entry.verificationStatus ?? "",
  )
    .trim()
    .toUpperCase();
  return raw === "UPLOADED" ? "PENDING" : raw;
};
const toneOf = (status) =>
  ["APPROVED", "SUCCESS", "CONFIRMED"].includes(status)
    ? "ok"
    : ["REJECTED", "FAILED", "DECLINED"].includes(status)
      ? "bad"
      : "wait";

// Text field that tells the screen it got focus (so it can scroll it into view).
function Field({ onFocusField, ...props }) {
  const ref = useRef(null);
  return <TextInput ref={ref} {...props} onFocus={() => onFocusField?.(ref)} />;
}

const PgWalletScreen = ({ navigation }) => {
  const userId = useSelector(selectUserId);

  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyError, setHistoryError] = useState("");
  const [transactions, setTransactions] = useState([]);
  const [howOpen, setHowOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Keyboard: hide the bottom tab bar while typing (it rides up on the keyboard
  // and eats the form's space) and scroll the focused field into view.
  // The app is edge-to-edge on Android, so the window no longer shrinks for the
  // keyboard: the scroll content gets the keyboard's height as bottom space,
  // otherwise the lower fields and the Submit button can't scroll above it.
  // (iOS handles this itself through automaticallyAdjustKeyboardInsets.)
  const [kbOpen, setKbOpen] = useState(false);
  const [kbHeight, setKbHeight] = useState(0);
  const scrollRef = useRef(null);
  const contentRef = useRef(null);
  const focusedRef = useRef(null);
  const scrollToField = useCallback((ref) => {
    const field = ref?.current;
    const content = contentRef.current;
    if (!field || !content || !field.measureLayout) return;
    field.measureLayout(
      content,
      (x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 110), animated: true }),
      () => {},
    );
  }, []);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      setKbOpen(true);
      if (Platform.OS === "android") setKbHeight(e?.endCoordinates?.height || 0);
      // Wait a frame for the extra space to lay out, then bring the field up.
      setTimeout(() => scrollToField(focusedRef.current), 80);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      setKbOpen(false);
      setKbHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [scrollToField]);
  const focusField = useCallback((ref) => {
    focusedRef.current = ref;
    // Moving between fields with the keyboard already up fires no keyboard
    // event, so scroll here too.
    setTimeout(() => scrollToField(ref), 250);
  }, [scrollToField]);
  const [payTab, setPayTab] = useState("bank"); // "bank" | "upi" — bank transfer first
  const [upiNote, setUpiNote] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  // Screenshot auto-fill: "reading" | "filled" | "partial" | "failed" | "" (idle).
  const [scan, setScan] = useState("");
  const scanIdRef = useRef(0);

  const pendingCount = useMemo(
    () => history.filter((e) => toneOf(statusOf(e)) === "wait").length,
    [history],
  );
  // Amount waiting for verification (shown on the balance card).
  const pendingAmount = useMemo(
    () =>
      history
        .filter((e) => toneOf(statusOf(e)) === "wait")
        .reduce((sum, e) => sum + (Number(e.transactionAmount ?? e.amount) || 0), 0),
    [history],
  );
  // Which add-money step the user is on (display only).
  const activeStep = formSuccess && !formError ? 3 : form.file ? 2 : 1;
  const insets = useSafeAreaInsets();
  const historySummary = useMemo(() => {
    if (loading) return "Loading…";
    if (historyError) return "Couldn't load. Tap to retry.";
    if (!history.length) return "No submissions yet";
    const pending = history.filter((e) => toneOf(statusOf(e)) === "wait").length;
    return `${history.length} submission${history.length === 1 ? "" : "s"}${pending ? ` · ${pending} pending` : ""}`;
  }, [history, historyError, loading]);

  const setField = useCallback((key, value) => setForm((prev) => ({ ...prev, [key]: value })), []);

  const loadWallet = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      setHistoryError("Unable to identify your account. Please sign in again.");
      return;
    }
    setHistoryError("");
    const [balRes, utrRes, txRes] = await Promise.allSettled([
      getWalletBalance(userId),
      fetchWalletUtrDetails(userId),
      getWalletTransactions(userId),
    ]);
    let fallback = 0;
    if (balRes.status === "fulfilled") {
      const raw = Number(balRes.value?.data?.balance ?? balRes.value?.balance ?? 0);
      fallback = Number.isFinite(raw) ? round2(raw) : 0;
    } else {
      logger.error("[Wallet] balance failed:", balRes.reason);
    }
    if (utrRes.status === "fulfilled") {
      const read = readUtrResponse(utrRes.value);
      setBalance(read.balance ?? fallback);
      setHistory(read.history);
    } else {
      logger.error("[Wallet] UTR history failed:", utrRes.reason);
      setBalance(fallback);
      setHistory([]);
      setHistoryError(utrRes.reason?.message || "Unable to load verification history.");
    }
    if (txRes.status === "fulfilled") {
      const items = txRes.value?.items ?? txRes.value;
      setTransactions(Array.isArray(items) ? items : []);
    }
    setLoading(false);
    setRefreshing(false);
  }, [userId]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadWallet();
  }, [loadWallet]);

  const pickDocument = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setFormError("Please allow photo access to upload your payment receipt or screenshot.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (!res.canceled && res.assets?.[0]) {
      const asset = res.assets[0];
      const file = {
        uri: asset.uri,
        name: asset.fileName || "wallet-utr-proof.jpg",
        type: asset.mimeType || "image/jpeg",
      };
      // A new screenshot replaces everything read from the previous one (as on web).
      setForm((prev) => ({ ...prev, file, transactionAmount: "", transactionDate: "", utrNumber: "" }));
      setFormError("");
      setFormSuccess("");
      autoFillFrom(file);
    }
  };

  // Reads amount, date and UTR from the screenshot (same rules as the website):
  // amount and UTR must both be readable, otherwise the image is rejected with
  // the server's message and removed. A newer screenshot cancels an older read.
  const autoFillFrom = async (file) => {
    const id = ++scanIdRef.current;
    setScan("reading");
    try {
      const found = await readBankTransferImage(file);
      if (id !== scanIdRef.current) return;
      const amount = Number(found.transactionAmount);
      const hasAmount = Number.isFinite(amount) && amount > 0;
      const utr = found.utrNumber ? String(found.utrNumber).trim() : "";
      if (!hasAmount || !utr) throw new Error("Unable to read amount or UTR number from the image");
      const today = toYmd(new Date());
      const date = found.transactionDate && found.transactionDate <= today ? found.transactionDate : "";
      setForm((prev) => ({ ...prev, transactionAmount: String(found.transactionAmount), transactionDate: date, utrNumber: utr }));
      setScan(date ? "filled" : "partial");
    } catch (err) {
      if (id !== scanIdRef.current) return;
      setScan("");
      setForm((prev) => ({ ...prev, file: null, transactionAmount: "", transactionDate: "", utrNumber: "" }));
      const raw = String(err?.message || "").trim();
      const message = !raw || /network request failed|failed to upload file|json/i.test(raw)
        ? "Unable to read UTR or transaction ID from the image. Please upload a clear payment screenshot."
        : raw;
      Alert.alert("Unable to Read Payment Image", message);
    }
  };

  const removeFile = () => {
    scanIdRef.current += 1;
    setScan("");
    // Removing the screenshot also clears the details read from it.
    setForm((prev) => ({ ...prev, file: null, transactionAmount: "", transactionDate: "", utrNumber: "" }));
    setFormError("");
  };

  // Same checks, order and payload as the website's "Submit for verification".
  const submit = async () => {
    const amount = Number(form.transactionAmount);
    setFormError("");
    setFormSuccess("");
    if (!userId) {
      setFormError("Your session has expired. Please sign in again.");
      return;
    }
    if (!form.file) {
      setFormError("Please upload a valid payment document.");
      return;
    }
    if (scan === "reading") {
      setFormError("Please wait while we read the details from your screenshot.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Transaction amount could not be read from the image. Please upload a clear payment screenshot.");
      return;
    }
    if (!form.utrNumber.trim()) {
      setFormError("UTR number could not be read from the image. Please upload a clear payment screenshot.");
      return;
    }
    if (!form.transactionDate) {
      setFormError("Please select the transaction date.");
      return;
    }
    setSubmitting(true);
    try {
      const upload = await uploadWalletDocument(userId, form.file);
      const data = Array.isArray(upload?.data) ? upload.data[0] : upload?.data;
      const documentId = Number(data?.documentId ?? upload?.documentId ?? data?.id ?? upload?.id);
      if (!Number.isInteger(documentId) || documentId <= 0) {
        throw new Error("The document upload did not return a valid document ID.");
      }
      await saveWalletUtrDetails({
        userId: Number(userId),
        transactionAmount: amount,
        transactionDate: new Date(`${form.transactionDate}T00:00:00`).toISOString(),
        documentId,
        utrNumber: form.utrNumber.trim(),
        ...(form.comments.trim() ? { comments: form.comments.trim() } : {}),
      });
      setForm(EMPTY_FORM);
      setScan("");
      setFormSuccess("Submitted for verification. Track its status in Bank transfer history.");
      Keyboard.dismiss();
      // Show the new entry straight away: refresh, then open the history
      // sheet, where it appears as Pending until it is verified.
      loadWallet();
      setHistoryOpen(true);
    } catch (err) {
      setFormError(err?.message || "Unable to submit UTR details.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PgLayout title="My Wallet" showBack onBack={() => navigation.goBack()} hideBottomBar>
      <ScrollView
        ref={scrollRef}
        style={styles.root}
        contentContainerStyle={[styles.scroll, kbHeight > 0 && { paddingBottom: kbHeight + pgTheme.space.lg }]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View ref={contentRef} collapsable={false} style={styles.stack}>
        {/* Balance */}
        <LinearGradient
          colors={BALANCE_BG}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.balanceCard}
        >
          <View style={styles.balanceText}>
            <Text style={styles.balanceLabel}>WALLET BALANCE</Text>
            {loading ? (
              <ActivityIndicator color={pgTheme.colors.goldSoft} style={styles.balanceLoader} />
            ) : (
              <Text style={styles.balanceValue} numberOfLines={1} adjustsFontSizeToFit>
                {formatINR(balance)}
              </Text>
            )}
            {/* Bank transfer history: a small link here instead of its own card. */}
            <TouchableOpacity
              style={styles.historyLink}
              onPress={() => setHistoryOpen(true)}
              activeOpacity={0.75}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Bank transfer history. ${historySummary}`}
            >
              <Ionicons name={pendingCount ? "time-outline" : "receipt-outline"} size={13} color={CHAMPAGNE} />
              <Text style={styles.historyLinkText} numberOfLines={1}>
                {pendingCount
                  ? `${pendingAmount > 0 ? `${formatINR(pendingAmount)} under review · ` : ""}${pendingCount} pending`
                  : "Transfer history"}
              </Text>
              <Ionicons name="chevron-forward" size={12} color={CHAMPAGNE} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.howBtn}
            onPress={() => setHowOpen(true)}
            activeOpacity={0.8}
            accessibilityRole="button"
          >
            <Ionicons name="help-circle-outline" size={15} color={CHAMPAGNE} />
            <Text style={styles.howBtnText}>How it works</Text>
          </TouchableOpacity>
        </LinearGradient>

        {/* Progress: Pay → Upload proof → Get balance */}
        <View style={styles.progress} accessibilityLabel={`Step ${activeStep} of 3: ${PROGRESS[activeStep - 1]}`}>
          {PROGRESS.map((label, i) => {
            const n = i + 1;
            const done = n < activeStep;
            const now = n === activeStep;
            return (
              <React.Fragment key={label}>
                {i > 0 ? <View style={[styles.progressLine, n <= activeStep && { backgroundColor: STEP_DONE }]} /> : null}
                <View style={styles.progressItem}>
                  <StepBadge n={n} active={activeStep} />
                  <Text
                    style={[styles.progressLabel, done && { color: STEP_DONE }, now && styles.progressLabelNow]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </View>
              </React.Fragment>
            );
          })}
        </View>

        {/* Pay to OXYGOLD: UPI QR or bank transfer */}
        <View style={[styles.card, activeStep === 1 && styles.cardNow]}>
          <View style={styles.stepTitleRow}>
            <StepBadge n={1} active={activeStep} />
            <Text accessibilityRole="header" style={styles.stepCardTitle}>Pay to OXYGOLD</Text>
          </View>
          <View style={styles.segment} accessibilityRole="tablist">
            {[
              { key: "bank", label: "Bank transfer", icon: "business-outline" },
              { key: "upi", label: "UPI QR", icon: "qr-code-outline" },
            ].map((t) => {
              const on = payTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.segmentBtn, on && styles.segmentOn]}
                  onPress={() => setPayTab(t.key)}
                  activeOpacity={0.8}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                >
                  <Ionicons name={t.icon} size={15} color={on ? pgTheme.colors.goldInk : pgTheme.colors.textMuted} />
                  <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {payTab === "upi" ? (
            <View style={styles.upiWrap}>
              <View style={styles.qrFrame}>
                <Image source={UPI_QR} style={styles.qr} resizeMode="contain" accessibilityLabel="OXYGOLD UPI QR code" />
              </View>
              <Text style={styles.upiPayee}>{UPI_PAYEE}</Text>
              <Text style={styles.upiId} selectable>
                UPI ID: {UPI_ID}
              </Text>
              {SHOW_UPI_APP_BUTTON ? (
              <TouchableOpacity
                style={styles.upiBtn}
                activeOpacity={0.85}
                onPress={() =>
                  Linking.openURL(UPI_URI)
                    .then(() => setUpiNote(""))
                    .catch(() => setUpiNote("No UPI app found on this phone. Scan the QR from another device instead."))
                }
              >
                <Ionicons name="phone-portrait-outline" size={16} color={pgTheme.colors.goldInk} />
                <Text style={styles.upiBtnText}>Pay with UPI app</Text>
              </TouchableOpacity>
              ) : null}
              <Text style={[styles.copyHint, styles.upiHint]}>
                {upiNote || "Scan with any UPI app and keep the UTR number."}
              </Text>
            </View>
          ) : (
            <>
              {/* Account details as a simple list: label left, value right. */}
              <View style={styles.bankGrid}>
                {BANK_DETAILS.map((row, i) => (
                  <View key={row.label} style={[styles.bankCell, i > 0 && styles.bankCellDivider]}>
                    <Text style={styles.bankLabel}>{row.label}</Text>
                    <Text style={styles.bankValue} selectable numberOfLines={2}>
                      {row.value}
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.copyHint}>NEFT · RTGS · IMPS  ·  Long-press to copy</Text>
            </>
          )}
        </View>

        {/* Add money */}
        <View style={[styles.card, styles.formCard, activeStep === 2 && styles.cardNow]}>
          <View style={styles.stepTitleRow}>
            <StepBadge n={2} active={activeStep} />
            <Text accessibilityRole="header" style={styles.stepCardTitle}>Upload payment screenshot</Text>
          </View>

          {form.file ? (
            <View style={styles.fileRow}>
              <Image source={{ uri: form.file.uri }} style={styles.fileThumb} />
              <View style={styles.fileInfo}>
                <Text style={styles.fileName} numberOfLines={1}>
                  {form.file.name}
                </Text>
                <View style={styles.fileMetaRow}>
                  <Ionicons name="checkmark-circle" size={13} color={pgTheme.colors.success} />
                  <Text style={styles.fileMeta}>Screenshot attached</Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.fileChangeBtn}
                onPress={pickDocument}
                hitSlop={6}
                disabled={scan === "reading" || submitting}
                accessibilityRole="button"
              >
                <Text style={styles.fileAction}>Change</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={removeFile} hitSlop={8} accessibilityLabel="Remove document">
                <Ionicons name="close" size={18} color={pgTheme.colors.textMuted} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.dropBox}
              onPress={pickDocument}
              activeOpacity={0.8}
              disabled={submitting}
              accessibilityRole="button"
              accessibilityLabel="Upload payment screenshot. Amount and UTR fill in for you."
            >
              <Ionicons name="image-outline" size={24} color={pgTheme.colors.goldInk} />
              <Text style={styles.dropTitle}>Tap to upload</Text>
              <Text style={styles.dropText}>
                Screenshot with the <Text style={styles.dropBold}>amount</Text> &amp; <Text style={styles.dropBold}>UTR</Text>. They fill in for you.
              </Text>
            </TouchableOpacity>
          )}
          {scan ? (
            <View style={styles.scanRow} accessibilityLiveRegion="polite">
              {scan === "reading" ? (
                <ActivityIndicator size="small" color={pgTheme.colors.goldInk} />
              ) : (
                <Ionicons
                  name={scan === "failed" ? "information-circle-outline" : "checkmark-circle"}
                  size={15}
                  color={scan === "failed" ? pgTheme.colors.textMuted : pgTheme.colors.success}
                />
              )}
              <Text style={[styles.scanText, scan !== "reading" && scan !== "failed" && { color: pgTheme.colors.success }]}>
                {scan === "reading"
                  ? "Reading details from screenshot…"
                  : scan === "filled"
                    ? "Details filled from screenshot. Please check them."
                    : scan === "partial"
                      ? "Amount and UTR filled. Please select the transaction date."
                      : "Couldn't read the details. Please enter them below."}
              </Text>
            </View>
          ) : null}

          {/* Amount and date share one row to keep the form short. */}
          <View style={styles.pairRow}>
          <View style={styles.pairCol}>
          <Text style={styles.inputLabel}>Amount</Text>
          <View style={[styles.input, styles.amountWrap]}>
            <Text style={styles.amountPrefix}>₹</Text>
            <Field
              onFocusField={focusField}
              style={styles.amountInput}
              value={form.transactionAmount}
              onChangeText={(v) => setField("transactionAmount", v.replace(/[^0-9.]/g, ""))}
              keyboardType="decimal-pad"
              placeholder="Auto-filled"
              placeholderTextColor={pgTheme.colors.textDisabled}
              accessibilityLabel="Transaction amount in rupees"
            />
          </View>
          </View>

          <View style={styles.pairCol}>
          <Text style={styles.inputLabel}>Date</Text>
          <TouchableOpacity style={[styles.input, styles.dateInput]} onPress={() => setDateOpen(true)} activeOpacity={0.8}>
            <Text style={form.transactionDate ? styles.inputText : styles.placeholderText}>
              {form.transactionDate ? formatYmd(form.transactionDate) : "Select date"}
            </Text>
            <Ionicons name="calendar-outline" size={18} color={pgTheme.colors.textMuted} />
          </TouchableOpacity>
          </View>
          </View>

          <Text style={styles.inputLabel}>UTR number</Text>
          <Field
            onFocusField={focusField}
            style={styles.input}
            value={form.utrNumber}
            onChangeText={(v) => setField("utrNumber", v)}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="Auto-filled"
            placeholderTextColor={pgTheme.colors.textDisabled}
          />

          {formError || formSuccess ? (
            <View style={[styles.notice, formError ? styles.noticeBad : styles.noticeOk]} accessibilityLiveRegion="polite">
              <Ionicons
                name={formError ? "alert-circle-outline" : "checkmark-circle-outline"}
                size={15}
                color={formError ? pgTheme.colors.danger : pgTheme.colors.success}
              />
              <Text style={[styles.noticeText, { color: formError ? pgTheme.colors.danger : pgTheme.colors.success }]}>
                {formError || formSuccess}
              </Text>
              {formSuccess && !formError ? (
                <TouchableOpacity onPress={() => setHistoryOpen(true)} hitSlop={8} accessibilityRole="button">
                  <Text style={[styles.retry, { color: pgTheme.colors.success }]}>View</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Step 3: verification */}
        <View style={[styles.card, activeStep === 3 && styles.cardNow]}>
          <View style={styles.stepTitleRow}>
            <StepBadge n={3} active={activeStep} />
            <Text accessibilityRole="header" style={[styles.stepCardTitle, { flex: 1 }]}>Verification</Text>
            <View style={[styles.vPill, activeStep === 3 && styles.vPillNow]}>
              <Text style={[styles.vPillText, activeStep === 3 && styles.vPillTextNow]}>
                {activeStep === 3 ? "Under review" : "After submit"}
              </Text>
            </View>
          </View>
          <Text style={styles.verifyText}>We check your payment and add it to your wallet. Track it in Transfer history.</Text>
        </View>

        {/* Wallet activity (credits / purchases), when the server has any */}
        {transactions.length > 0 ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, styles.activityTitle]}>Wallet activity</Text>
            <View style={styles.txCard}>
              {transactions.map((tx, i) => (
                <WalletTransaction key={String(tx.transactionId ?? i)} transaction={tx} last={i === transactions.length - 1} />
              ))}
            </View>
          </View>
        ) : null}
        </View>
      </ScrollView>

      {/* Sticky submit (the bottom menu is hidden on this page). */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <TouchableOpacity
          style={[styles.submitBtn, submitting && styles.submitBtnBusy]}
          onPress={submit}
          disabled={submitting}
          activeOpacity={0.85}
        >
          {submitting ? <ActivityIndicator size="small" color={pgTheme.colors.onPrimary} /> : null}
          <Text style={styles.submitText}>{submitting ? "Uploading and submitting..." : "Submit for verification"}</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={historyOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setHistoryOpen(false)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={styles.sheetBackdrop} onPress={() => setHistoryOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text accessibilityRole="header" style={styles.sheetTitle}>Bank transfer history</Text>
              {loading || refreshing ? <ActivityIndicator size="small" color={pgTheme.colors.goldInk} /> : (
                <TouchableOpacity onPress={onRefresh} hitSlop={10} accessibilityLabel="Refresh">
                  <Ionicons name="refresh" size={19} color={pgTheme.colors.textMuted} />
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={() => setHistoryOpen(false)} hitSlop={10} accessibilityLabel="Close">
                <Ionicons name="close" size={22} color={pgTheme.colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
              {historyError ? (
                <View style={[styles.notice, styles.noticeBad]}>
                  <Ionicons name="alert-circle-outline" size={15} color={pgTheme.colors.danger} />
                  <Text style={[styles.noticeText, { color: pgTheme.colors.danger }]}>{historyError}</Text>
                  <TouchableOpacity onPress={onRefresh} hitSlop={8}>
                    <Text style={styles.retry}>Try again</Text>
                  </TouchableOpacity>
                </View>
              ) : !loading && history.length === 0 ? (
                <Text style={styles.emptyBox}>No bank transfer submissions yet.</Text>
              ) : (
                history.map((entry, index) => <HistoryRow key={String(entry.id ?? entry.utrId ?? entry.documentId ?? index)} entry={entry} />)
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <HowItWorksModal visible={howOpen} onClose={() => setHowOpen(false)} />
      <DatePickerModal
        visible={dateOpen}
        value={form.transactionDate}
        onClose={() => setDateOpen(false)}
        onPick={(ymd) => {
          setField("transactionDate", ymd);
          setDateOpen(false);
        }}
      />
    </PgLayout>
  );
};

const HistoryRow = React.memo(function HistoryRow({ entry }) {
  const status = statusOf(entry);
  const tone = toneOf(status);
  const amount = entry.transactionAmount ?? entry.amount;
  const date = entry.transactionDate ?? entry.createdAt;
  const comment = entry.comments ?? entry.comment;
  const slipUrl = resolveImageUrl(entry.transactionSlipUrl ?? entry.documentUrl ?? entry.documentPath);
  return (
    <View style={styles.historyCard}>
      <View style={styles.historyTop}>
        <View style={styles.historyLeft}>
          <Text style={styles.historyUtr} selectable>
            UTR: {entry.utrNumber ?? entry.utr ?? "—"}
          </Text>
          <Text style={styles.historyDate}>{date ? formatDateOnly(date) : "—"}</Text>
        </View>
        <View style={styles.historyRight}>
          {amount != null ? <Text style={styles.historyAmount}>{formatINR(amount)}</Text> : null}
          <View style={[styles.pill, styles[`pill_${tone}`]]}>
            <Text style={[styles.pillText, styles[`pillText_${tone}`]]}>{status || "STATUS UNAVAILABLE"}</Text>
          </View>
        </View>
      </View>
      {comment || slipUrl ? (
        <View style={styles.historyFoot}>
          {comment ? <Text style={styles.historyComment}>{comment}</Text> : null}
          {slipUrl ? (
            <TouchableOpacity onPress={() => Linking.openURL(slipUrl).catch(() => {})} hitSlop={6}>
              <Text style={styles.slipLink}>View payment slip</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

const WalletTransaction = React.memo(function WalletTransaction({ transaction, last }) {
  const credit = transaction.type === "LOAD";
  return (
    <View style={[styles.txRow, !last && styles.txDivider]}>
      <View style={[styles.txIcon, credit ? styles.txIconCredit : styles.txIconDebit]}>
        <Ionicons
          name={credit ? "arrow-down-outline" : "arrow-up-outline"}
          size={16}
          color={credit ? pgTheme.colors.success : pgTheme.colors.danger}
        />
      </View>
      <View style={styles.txMid}>
        <Text style={styles.txTitle}>{credit ? "Added to wallet" : "Product purchase"}</Text>
        <Text style={styles.historyDate}>{transaction.createdAt ? formatDateOnly(transaction.createdAt) : "—"}</Text>
      </View>
      <View style={styles.historyRight}>
        <Text style={[styles.historyAmount, credit && { color: pgTheme.colors.success }]}>
          {credit ? "+" : "-"}
          {formatINR(transaction.amount)}
        </Text>
        {transaction.status ? <Text style={styles.txStatus}>{transaction.status}</Text> : null}
      </View>
    </View>
  );
});

function HowItWorksModal({ visible, onClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.dialog} onPress={() => {}}>
          <View style={styles.dialogHead}>
            <Ionicons name="help-circle-outline" size={20} color={pgTheme.colors.goldInk} />
            <Text style={styles.dialogTitle}>How OXYGOLD Wallet Works</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={pgTheme.colors.textMuted} />
            </TouchableOpacity>
          </View>
          {HOW_IT_WORKS.map((step, i) => (
            <View key={step.title} style={styles.step}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>{i + 1}</Text>
              </View>
              <View style={styles.stepBody}>
                <Text style={styles.stepTitle}>{step.title}</Text>
                <Text style={styles.stepText}>{step.text}</Text>
              </View>
            </View>
          ))}
          <TouchableOpacity style={styles.gotIt} onPress={onClose} activeOpacity={0.85}>
            <Text style={[styles.submitText, styles.gotItText]}>Got it</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// Small month calendar (no native date picker in this build). Future dates are off.
function DatePickerModal({ visible, value, onClose, onPick }) {
  const today = useMemo(() => new Date(), [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  useEffect(() => {
    if (!visible) return;
    const [y, m] = String(value || "").split("-").map(Number);
    setMonth(y && m ? new Date(y, m - 1, 1) : new Date(today.getFullYear(), today.getMonth(), 1));
  }, [visible, value, today]);
  const todayYmd = toYmd(today);
  const atCurrentMonth = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();
  const cells = useMemo(() => {
    const first = month.getDay();
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const out = Array.from({ length: first }, () => null);
    for (let d = 1; d <= days; d += 1) out.push(d);
    while (out.length % 7) out.push(null);
    return out;
  }, [month]);
  const shift = (n) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.dialog} onPress={() => {}}>
          <View style={styles.calHead}>
            <TouchableOpacity onPress={() => shift(-1)} hitSlop={10} accessibilityLabel="Previous month">
              <Ionicons name="chevron-back" size={20} color={pgTheme.colors.text} />
            </TouchableOpacity>
            <Text style={[styles.dialogTitle, styles.calTitle]}>
              {MONTHS[month.getMonth()]} {month.getFullYear()}
            </Text>
            <TouchableOpacity
              onPress={() => shift(1)}
              disabled={atCurrentMonth}
              hitSlop={10}
              accessibilityLabel="Next month"
            >
              <Ionicons name="chevron-forward" size={20} color={atCurrentMonth ? pgTheme.colors.border : pgTheme.colors.text} />
            </TouchableOpacity>
          </View>
          <View style={styles.calGrid}>
            {WEEKDAYS.map((w, i) => (
              <Text key={`w${i}`} style={styles.calWeek}>
                {w}
              </Text>
            ))}
            {cells.map((d, i) => {
              if (!d) return <View key={`e${i}`} style={styles.calCell} />;
              const ymd = toYmd(new Date(month.getFullYear(), month.getMonth(), d));
              const future = ymd > todayYmd;
              const selected = ymd === value;
              return (
                <TouchableOpacity
                  key={ymd}
                  style={[styles.calCell, selected && styles.calSelected]}
                  disabled={future}
                  onPress={() => onPick(ymd)}
                >
                  <Text
                    style={[
                      styles.calDay,
                      ymd === todayYmd && styles.calToday,
                      future && styles.calFuture,
                      selected && styles.calSelectedText,
                    ]}
                  >
                    {d}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.calFoot}>
            <TouchableOpacity onPress={() => onPick(todayYmd)} hitSlop={8}>
              <Text style={styles.slipLink}>Today</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Text style={styles.calCancel}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const c = pgTheme.colors;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "transparent" }, // cream paper page (from PgLayout)
  scroll: { paddingHorizontal: pgTheme.space.lg, paddingTop: pgTheme.space.md, paddingBottom: pgTheme.space.xl },
  stack: { gap: pgTheme.spacing.betweenCards },

  balanceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: pgTheme.radius.card,
    paddingHorizontal: pgTheme.spacing.screen,
    paddingVertical: pgTheme.spacing.cardPadding,
  },
  balanceText: { flex: 1, minWidth: 0 },
  balanceLabel: { fontSize: pgTheme.font.micro, fontWeight: pgTheme.weight.semibold, color: CHAMPAGNE, letterSpacing: 1.4, opacity: 0.9 },
  balanceValue: { marginTop: 2, fontSize: pgTheme.font.display, fontWeight: pgTheme.weight.bold, color: "#FFFFFF", letterSpacing: -0.3, fontVariant: ["tabular-nums"] },
  balanceLoader: { alignSelf: "flex-start", marginTop: 8 },
  howBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: c.onDarkWash, // flat, no outline
    borderRadius: pgTheme.button.radius,
    height: pgTheme.button.height.sm,
    paddingHorizontal: pgTheme.button.paddingX.sm,
  },
  howBtnText: { fontSize: pgTheme.button.fontSize.sm, fontWeight: pgTheme.button.fontWeight, color: CHAMPAGNE },
  historyLink: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 4, marginTop: 6 },
  historyLinkText: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.semibold, color: CHAMPAGNE },
  sheetOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: c.overlay },
  sheetBackdrop: { ...StyleSheet.absoluteFillObject },
  sheet: {
    maxHeight: "82%",
    backgroundColor: c.bgSubtle,
    borderTopLeftRadius: pgTheme.radius.sheet,
    borderTopRightRadius: pgTheme.radius.sheet,
    paddingBottom: 24,
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: c.bg,
    borderTopLeftRadius: pgTheme.radius.sheet,
    borderTopRightRadius: pgTheme.radius.sheet,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.dividerLine,
  },
  sheetTitle: { ...pgTheme.textStyles.title, flex: 1 },
  sheetBody: { padding: 16 },

  // Flat white cards on the white page: hairline outline, no shadow.
  card: { backgroundColor: c.cardBg, borderRadius: pgTheme.radius.card, padding: pgTheme.spacing.cardPadding, borderWidth: StyleSheet.hairlineWidth, borderColor: c.dividerLine },
  formCard: {},
  // Current step: soft champagne edge + gentle lift (no heavy outline).
  cardNow: {
    borderWidth: 1,
    borderColor: "rgba(184,134,11,0.35)",
    shadowColor: "#B8860B",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  progress: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: c.cardBg,
    borderRadius: pgTheme.radius.card,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.dividerLine,
  },
  progressItem: { alignItems: "center", gap: 5, width: 84 },
  progressLine: { flex: 1, height: 2, borderRadius: 1, marginTop: 12, backgroundColor: c.dividerLine },
  progressLabel: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.medium, color: c.textCaption },
  progressLabelNow: { color: c.goldInk, fontWeight: "800" },
  badge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.bgSubtle,
    borderWidth: 1,
    borderColor: c.dividerLine,
  },
  badgeText: { fontSize: 13, fontWeight: "800", color: c.textCaption },
  stepTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepCardTitle: { fontSize: pgTheme.font.title, fontWeight: pgTheme.weight.bold, color: c.textTitle },
  dropBox: {
    marginTop: 12,
    alignItems: "center",
    gap: 4,
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: pgTheme.radius.input,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#C9A24A",
    backgroundColor: c.goldWash,
  },
  dropTitle: { fontSize: pgTheme.font.body, fontWeight: "800", color: c.textTitle },
  dropText: { fontSize: pgTheme.font.caption, lineHeight: 17, color: c.textBody, textAlign: "center" },
  dropBold: { fontWeight: "800", color: c.textTitle },
  vPill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: c.bgSubtle },
  vPillNow: { backgroundColor: c.accentTint },
  vPillText: { fontSize: 11, fontWeight: pgTheme.weight.semibold, color: c.textCaption },
  vPillTextNow: { color: c.goldInk, fontWeight: "800" },
  verifyText: { marginTop: 6, fontSize: pgTheme.font.caption, lineHeight: 18, color: c.textBody },
  footer: {
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: 10,
    backgroundColor: c.cardBg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.dividerLine,
  },
  // Card headings in capitals, slightly tracked.
  cardTitle: { fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.semibold, letterSpacing: 0.6, color: c.textTitle },
  cardSub: { ...pgTheme.textStyles.caption, marginTop: 2, lineHeight: 16 },
  // Underline tabs (like Active / Winners on Home), not boxed buttons.
  segment: {
    flexDirection: "row",
    marginTop: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.dividerLine,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
    marginBottom: -StyleSheet.hairlineWidth,
  },
  segmentOn: { borderBottomColor: c.goldInk },
  segmentText: { fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.semibold, color: c.textCaption },
  segmentTextOn: { color: c.goldInk, fontWeight: "600" },
  upiWrap: { alignItems: "center", marginTop: 12 },
  qrFrame: { padding: 6, borderRadius: pgTheme.radius.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.dividerLine, backgroundColor: c.bg },
  qr: { width: 176, height: 176 },
  upiPayee: { ...pgTheme.textStyles.headline, marginTop: 10, textAlign: "center" },
  upiId: { marginTop: 3, fontSize: pgTheme.font.caption, color: c.textBody, textAlign: "center" },
  upiBtn: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: c.actionSecondaryBg, // secondary button, flat
    borderRadius: pgTheme.button.radius,
    height: pgTheme.button.height.md,
    paddingHorizontal: pgTheme.button.paddingX.md,
  },
  upiHint: { textAlign: "center", lineHeight: 16 },
  upiBtnText: { fontSize: pgTheme.button.fontSize.md, fontWeight: pgTheme.button.fontWeight, color: c.onActionSecondary },
  // Account details sit on a warm ivory panel so they stand out from the card.
  bankGrid: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 0,
    borderRadius: pgTheme.radius.button,
    backgroundColor: c.ivory, // flat panel, no outline
  },
  bankCell: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 8 },
  bankCellDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.ivoryBorder },
  bankLabel: { fontSize: pgTheme.font.caption, color: c.textCaption },
  bankValue: { flexShrink: 1, fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.semibold, color: c.text, textAlign: "right", fontVariant: ["tabular-nums"] },
  copyHint: { ...pgTheme.textStyles.caption, marginTop: 10 },

  inputLabel: { marginTop: 10, marginBottom: 4, fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.semibold, color: c.textBody },
  input: {
    borderWidth: 1,
    borderColor: c.dividerLine,
    backgroundColor: c.bg,
    borderRadius: pgTheme.radius.input,
    minHeight: pgTheme.button.height.md,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: pgTheme.font.body,
    color: c.textTitle,
  },
  pairRow: { flexDirection: "row", gap: 10 },
  pairCol: { flex: 1, minWidth: 0 },
  dateInput: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  amountWrap: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 0 },
  amountPrefix: { fontSize: 14, fontWeight: "600", color: c.textSecondary },
  amountInput: { flex: 1, minHeight: 38, fontSize: 14, fontWeight: "500", color: c.text, paddingVertical: 0 },
  inputText: { fontSize: pgTheme.font.body, color: c.textTitle },
  placeholderText: { fontSize: pgTheme.font.body, color: c.textDisabled, flexShrink: 1 },
  fileRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: pgTheme.radius.input,
    backgroundColor: c.goldWash,
    borderWidth: 1,
    borderColor: "rgba(184,134,11,0.22)",
    padding: 8,
  },
  fileInfo: { flex: 1, minWidth: 0, gap: 2 },
  fileMetaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  fileMeta: { fontSize: 12, fontWeight: "600", color: c.success },
  fileChangeBtn: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: c.cardBg,
    borderWidth: 1,
    borderColor: "rgba(184,134,11,0.35)",
  },
  fileChip: { backgroundColor: c.pillBg, borderRadius: pgTheme.radius.badge, paddingHorizontal: 9, paddingVertical: 5 },
  fileChipText: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.semibold, color: c.pillInk },
  fileThumb: { width: 44, height: 44, borderRadius: 8, backgroundColor: c.bgSubtle },
  fileName: { fontSize: pgTheme.font.body, fontWeight: "600", color: c.textTitle },
  fileAction: { fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.semibold, color: c.accentGoldInk },
  scanRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 7 },
  scanText: { flex: 1, fontSize: 12, lineHeight: 16, color: c.textMuted },

  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 14,
    borderRadius: pgTheme.radius.button,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeBad: { backgroundColor: c.negativeTint }, // flat tint, no outline
  noticeOk: { backgroundColor: c.positiveTint },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: "600" },
  retry: { fontSize: 12, fontWeight: "600", color: c.danger, textDecorationLine: "underline" },

  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: c.actionPrimary, // primary button: maroon, 46dp, flat
    borderRadius: pgTheme.button.radius,
    height: pgTheme.button.height.lg,
  },
  submitBtnBusy: { opacity: 0.65 },
  submitText: { fontSize: pgTheme.button.fontSize.lg, fontWeight: pgTheme.button.fontWeight, color: c.onActionPrimary },
  gotItText: { fontSize: pgTheme.button.fontSize.md },

  section: { marginTop: 4 },
  sectionTitle: { flex: 1, ...pgTheme.textStyles.section },
  emptyBox: {
    backgroundColor: c.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.dividerLine,
    borderRadius: pgTheme.radius.card,
    paddingHorizontal: 12,
    paddingVertical: 14,
    fontSize: pgTheme.font.body,
    color: c.textCaption,
    textAlign: "center",
  },
  historyCard: {
    backgroundColor: c.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.dividerLine,
    borderRadius: pgTheme.radius.card,
    padding: pgTheme.spacing.cardPadding,
    marginBottom: pgTheme.spacing.betweenCards,
  },
  historyTop: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  historyLeft: { flex: 1, minWidth: 0 },
  historyRight: { alignItems: "flex-end" },
  historyUtr: pgTheme.textStyles.label,
  historyDate: { ...pgTheme.textStyles.caption, marginTop: 3 },
  historyAmount: { fontSize: pgTheme.font.body, fontWeight: pgTheme.weight.bold, color: c.textTitle },
  pill: { marginTop: 5, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  pill_ok: { backgroundColor: c.successTint },
  pill_bad: { backgroundColor: c.dangerTint },
  pill_wait: { backgroundColor: c.warningTint },
  pillText: { fontSize: 11, fontWeight: "600", letterSpacing: 0.4 },
  pillText_ok: { color: c.positive },
  pillText_bad: { color: c.negative },
  pillText_wait: { color: c.caution },
  historyFoot: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.dividerLine,
  },
  historyComment: { flexShrink: 1, fontSize: pgTheme.font.caption, color: c.textBody },
  slipLink: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.semibold, color: c.accentGoldInk },

  txCard: { backgroundColor: c.cardBg, borderRadius: pgTheme.radius.card, paddingHorizontal: pgTheme.spacing.cardPadding, borderWidth: StyleSheet.hairlineWidth, borderColor: c.dividerLine },
  txRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  txDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.dividerLine },
  txIcon: { width: 34, height: 34, borderRadius: pgTheme.radius.round, alignItems: "center", justifyContent: "center" },
  txIconCredit: { backgroundColor: c.positiveTint },
  txIconDebit: { backgroundColor: c.negativeTint },
  txMid: { flex: 1, minWidth: 0 },
  txTitle: pgTheme.textStyles.label,
  txStatus: { marginTop: 3, fontSize: pgTheme.font.micro, fontWeight: pgTheme.weight.semibold, color: c.textCaption },

  overlay: { flex: 1, backgroundColor: c.overlay, alignItems: "center", justifyContent: "center", padding: 20 },
  dialog: { width: "100%", maxWidth: 420, backgroundColor: c.bg, borderRadius: pgTheme.radius.sheet, padding: pgTheme.space.lg },
  dialogHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: 12,
    marginBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.dividerLine,
  },
  dialogTitle: { ...pgTheme.textStyles.title, flex: 1, textAlign: "left" },
  step: { flexDirection: "row", gap: 12, marginTop: 12 },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: c.pillBg,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { fontSize: 11, fontWeight: "600", color: c.pillInk },
  stepBody: { flex: 1 },
  stepTitle: pgTheme.textStyles.label,
  stepText: { marginTop: 2, fontSize: pgTheme.font.caption, lineHeight: 17, color: c.textBody },
  gotIt: {
    alignSelf: "flex-end",
    marginTop: 18,
    backgroundColor: c.actionPrimary,
    borderRadius: pgTheme.button.radius,
    height: pgTheme.button.height.md,
    justifyContent: "center",
    paddingHorizontal: pgTheme.button.paddingX.md,
  },

  calHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  calTitle: { textAlign: "center" },
  activityTitle: { marginBottom: 10 },
  calGrid: { flexDirection: "row", flexWrap: "wrap" },
  calWeek: { width: `${100 / 7}%`, textAlign: "center", fontSize: 11, fontWeight: "600", color: c.textMuted, paddingVertical: 6 },
  calCell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: "center", justifyContent: "center", borderRadius: 999 },
  calDay: { fontSize: 14, color: c.text },
  calToday: { fontWeight: "600", color: c.goldInk },
  calFuture: { color: c.border },
  calSelected: { backgroundColor: c.actionPrimary },
  calSelectedText: { color: c.onPrimary, fontWeight: "600" },
  calFoot: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 },
  calCancel: { fontSize: 13, fontWeight: "600", color: c.textMuted },
});

export default PgWalletScreen;
