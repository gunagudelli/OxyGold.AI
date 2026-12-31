import * as pgTheme from "../theme";
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Alert,
  Image,
  Linking,
} from "react-native";
import { useSelector, useDispatch } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import {
  selectUserId,
  selectUserEmail,
  selectUserPhone,
  selectRefreshToken,
} from "../../store/authSlice";
import { apiGet, apiPost } from "../../services/apiClient";
import { handleLogout } from "../../services/logoutService";
import { PHYSICAL_GOLD_BASE_URL } from "../../constants/api";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import FadeSlideIn from "../components/FadeSlideIn";
import GuestLoginSheet from "../components/GuestLoginSheet";
import { getUserOrders, getUserAddresses, verifyPan, writeQuery, fetchWalletUtrDetails } from "../api/physicalGoldApi";
import { logger } from '../../utils/logger';

// Wallet is hidden for now — flip to true to bring back the Wallet tile on
// the profile summary (the PgWallet screen and API are untouched).
const SHOW_WALLET = true;

// ─── Design Tokens — premium, restrained. One accent, used sparingly. ────────
const T = {
  ink: pgTheme.colors.text,
  subtle: pgTheme.colors.textMuted,
  faint: pgTheme.colors.textDisabled,
  bg: pgTheme.colors.bg,
  surface: pgTheme.colors.bg,
  divider: pgTheme.colors.divider,
  gold: pgTheme.colors.primary,
  goldTint: pgTheme.colors.goldWash,
  goldBorder: pgTheme.colors.goldEdge,
  danger: pgTheme.colors.danger,
};

// ─── SectionHead — title + optional subtitle above a group of rows ──────────
const SectionHead = ({ title, subtitle, inCard }) => (
  <View style={styles.sectionHead}>
    <Text accessibilityRole="header" style={inCard ? styles.cardTitle : styles.sectionTitle}>{title}</Text>
    {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
  </View>
);

// ─── InfoRow — label left, value/input right ─────────────────────────────────
// Memoized, and takes a stable field key + a stable onFieldChange callback
// (instead of a fresh inline onChangeText closure per render) — that's what
// actually lets React skip re-rendering every OTHER row on each keystroke.
// Without this, typing into one field re-rendered the whole Personal
// Information section on every character, which is what felt laggy.
const InfoRow = React.memo(
  ({ label, icon, required, value, placeholder, editing, editable = true, fieldKey, onFieldChange, onAdd, last, verified, ...inputProps }) => {
    const [focused, setFocused] = useState(false);
    // Edit mode: clean stacked field — label on top, full-width input below.
    if (editing) {
      return (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>
            {label}
            {required && <Text style={styles.fieldLabelRequired}> *</Text>}
          </Text>
          {editable ? (
            <TextInput
              style={[styles.fieldInput, focused && styles.fieldInputFocused]}
              value={value}
              onChangeText={(text) => onFieldChange(fieldKey, text)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={placeholder}
              placeholderTextColor={T.faint}
              {...inputProps}
            />
          ) : (
            <View style={[styles.fieldInput, styles.fieldInputDisabled]}>
              <Text style={styles.fieldDisabledText}>{value || "—"}</Text>
              <Ionicons name="lock-closed-outline" size={14} color={T.faint} />
            </View>
          )}
        </View>
      );
    }
    return (
    <View style={[styles.infoRow, !last && styles.infoRowDivider]}>
      <View style={styles.infoRowLeft}>
        {/* Required marks only matter while editing. */}
        {!!icon && <Ionicons name={icon} size={16} color={pgTheme.colors.accentGold} importantForAccessibility="no" />}
        <Text style={styles.infoLabel}>{label}</Text>
      </View>
      {editing && editable ? (
        <TextInput
          style={[styles.infoInput, focused && styles.infoInputFocused]}
          value={value}
          onChangeText={(text) => onFieldChange(fieldKey, text)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={T.faint}
          textAlign="right"
          {...inputProps}
        />
      ) : (
        <View style={styles.infoValueRow}>
          {value ? (
            <Text style={styles.infoValue}>{value}</Text>
          ) : editable && onAdd ? (
            <AddLink label={label} onPress={onAdd} />
          ) : (
            <Text style={[styles.infoValue, styles.infoValueEmpty]}>—</Text>
          )}
          {verified && value && (
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark-circle" size={12} color={pgTheme.colors.positive} />
              <Text style={styles.verifiedBadgeText}>Verified</Text>
            </View>
          )}
        </View>
      )}
    </View>
    );
  },
);

// Shown in place of an empty value: a gentle prompt that opens edit mode,
// instead of a grey "Not provided".
const AddLink = ({ label, onPress }) => (
  <TouchableOpacity
    accessibilityRole="button"
    accessibilityLabel={`Add ${label}`}
    onPress={onPress}
    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    style={styles.addLink}
    activeOpacity={0.7}
  >
    <Ionicons name="add-circle-outline" size={15} color={pgTheme.colors.goldDeep} />
    <Text style={styles.addLinkText}>Add</Text>
  </TouchableOpacity>
);

// ─── Main Component ──────────────────────────────────────────────────────────
const PgProfileScreen = ({ navigation, route }) => {
  const dispatch = useDispatch();
  const userId = useSelector(selectUserId);
  const userEmail = useSelector(selectUserEmail);
  const userPhone = useSelector(selectUserPhone);
  const refreshToken = useSelector(selectRefreshToken);
  const returnTo = route?.params?.returnTo;

  const [profile, setProfile] = useState(null);
  const [wallet, setWallet] = useState(0);
  const [ordersCount, setOrdersCount] = useState(0);
  const [addressesCount, setAddressesCount] = useState(0);
  const [primaryAddressText, setPrimaryAddressText] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  // Personal details stay folded into one row until the user opens them (or edits).
  const [detailsOpen, setDetailsOpen] = useState(false);
  const showDetails = detailsOpen || editing;
  useEffect(() => { if (editing) setDetailsOpen(true); }, [editing]);
  const [saving, setSaving] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [formData, setFormData] = useState({});
  // Stable across renders (functional update, no `formData` in the
  // dependency array) — this is what InfoRow relies on to stay memoized.
  const startEditing = useCallback(() => setEditing(true), []);

  const handleFieldChange = useCallback((key, text) => {
    setFormData((prev) => ({ ...prev, [key]: text }));
  }, []);
  // PAN needs its own stable callback — uppercases the text as it's typed.
  const handlePanChange = useCallback((key, text) => {
    setFormData((prev) => ({ ...prev, panNumber: text.toUpperCase() }));
    setPanVerified(false);
  }, []);
  const [panVerified, setPanVerified] = useState(false);
  const [verifyingPan, setVerifyingPan] = useState(false);
  const [showGuestSheet, setShowGuestSheet] = useState(false);

  useEffect(() => {
    fetchProfileData();
  }, [userId]);

  // Full-screen loader only on the first load for this account; reloading
  // after Save refreshes the details in place.
  const loadedForRef = useRef(null);
  // afterSave: the reload right after a successful save. If that reload fails,
  // the saved values stay on screen and no error popup is shown.
  const fetchProfileData = async ({ afterSave = false } = {}) => {
    if (!userId) {
      setLoading(false);
      return;
    }
    try {
      if (loadedForRef.current !== userId) setLoading(true);


      // Same reads as before, started together instead of one after another:
      // the screen opens as soon as the profile arrives; wallet and counts fill in after.
      const walletReq = SHOW_WALLET
        ? Promise.allSettled([
          fetchWalletUtrDetails(userId),
          apiGet(`${PHYSICAL_GOLD_BASE_URL}/wallet/getWallet/${userId}`),
        ])
        : null;
      const statsReq = Promise.allSettled([getUserOrders(userId), getUserAddresses(userId)]);

      const data = await apiGet(`${PHYSICAL_GOLD_BASE_URL}/auth/getUserBasedOnUserId`, {
        params: { userId },
      });


      const profileData = data?.data?.body || data?.data || data || {};


      setProfile(profileData);
      const formFields = {
        firstName: profileData.firstName || profileData.name || "",
        lastName: profileData.lastName || "",
        email: profileData.email || userEmail || "",
        mobileNumber: profileData.mobileNumber || profileData.phone || userPhone || "",
        alterMobileNumber:
          profileData.alterMobileNumber || profileData.alternativeNumber || "",
        // WhatsApp is required; most people use their primary mobile, so it's
        // pre-filled with that when empty (still editable).
        whatsappNumber:
          profileData.whatsappNumber ||
          profileData.whatsAppNumber ||
          profileData.mobileNumber ||
          profileData.phone ||
          userPhone ||
          "",
        gender: profileData.gender || "",
        panNumber: profileData.panNumber || profileData.pan || "",
      };


      setFormData(formFields);
      setPanVerified(Boolean(profileData.panVerified));
      loadedForRef.current = userId;
      setLoading(false);

      // Required: first name, last name, gender, WhatsApp number, email and
      // PAN (mobile is the login number). WhatsApp is read from
      // what the server has saved, not the pre-filled form value.
      const hasFirstName = !!formFields.firstName;
      const hasLastName = !!formFields.lastName;
      const hasEmail = !!formFields.email;
      const hasGender = !!formFields.gender;
      const hasWhatsapp = !!(profileData.whatsappNumber || profileData.whatsAppNumber);
      const hasPan = !!formFields.panNumber;

      // Show message if any required field is missing
      if (!hasFirstName || !hasLastName || !hasEmail || !hasGender || !hasWhatsapp || !hasPan) {
        setTimeout(() => {
          if (!navigation.isFocused()) return;
          Alert.alert(
            "Complete Your Profile",
            "Please fill your profile details",
            [
              { text: "Fill Now", onPress: () => setEditing(true) },
              { text: "Later", style: "cancel" }
            ]
          );
        }, 500);
      }

      if (SHOW_WALLET) {
        // Same balance as the website: approved amount (UTR details), else getWallet.
        const [utrRes, walletRes] = await walletReq;
        const raw = utrRes.status === "fulfilled"
          ? utrRes.value?.transactionAmount ?? utrRes.value?.data?.transactionAmount
          : undefined;
        const approved = Number(raw);
        if (raw !== undefined && raw !== null && Number.isFinite(approved)) setWallet(Math.round(approved * 100) / 100);
        else if (walletRes.status === "fulfilled") setWallet(walletRes.value?.data?.balance || walletRes.value?.balance || 0);
      }

      // Quick-stats counts for the profile header tiles — best-effort, read-only.
      const [ordersRes, addressesRes] = await statsReq;
      if (ordersRes.status === "fulfilled") setOrdersCount(ordersRes.value?.length || 0);
      if (addressesRes.status === "fulfilled") {
        const list = Array.isArray(addressesRes.value) ? addressesRes.value : [];
        setAddressesCount(list.length);
        const def = list.find((a) => a.isDefault || a.defaultAddress) || list[0];
        if (def) {
          const line = [def.addressType || def.label, def.addressLine1 || def.street, def.city, def.pincode]
            .filter(Boolean)
            .join(" · ");
          setPrimaryAddressText(line);
        } else {
          setPrimaryAddressText("");
        }
      }
    } catch (e) {
      // For new users or 404, just show empty profile (no error)
      if (afterSave) {
        // Reload after a successful save failed: keep the values just saved on screen.
      } else if (e?.status === 404) {
        setProfile({});
        const emptyFormData = {
          firstName: "",
          lastName: "",
          email: userEmail || "",
          mobileNumber: userPhone || "",
          alterMobileNumber: "",
          whatsappNumber: "",
          gender: "",
          panNumber: "",
        };
        setFormData(emptyFormData);

        // Show message for new user to fill profile
        setTimeout(() => {
          if (!navigation.isFocused()) return;
          Alert.alert(
            "Complete Your Profile",
            "Please fill your profile details",
            [
              { text: "Fill Now", onPress: () => setEditing(true) },
              { text: "Later", style: "cancel" }
            ]
          );
        }, 500);
      } else if (e?.status >= 500 && !afterSave) {
        // Only show error for actual server errors
        Alert.alert("Error", "Server error. Please try again later.");
      }
      // For other errors, silently handle and show empty profile
    } finally {
      loadedForRef.current = userId;
      setLoading(false);
    }
  };

  const handleSaveProfile = async () => {
    // Validate name fields - required, only letters and spaces
    const nameRegex = /^[a-zA-Z\s]+$/;
    if (!formData.firstName?.trim()) {
      Alert.alert("First Name Required", "Please enter your first name");
      return;
    }
    if (!nameRegex.test(formData.firstName)) {
      Alert.alert("Invalid Name", "First name should contain only letters");
      return;
    }
    // Last name is required by the backend's profile check, and may only
    // contain letters and spaces.
    const lastName = (formData.lastName || "").trim();
    if (!lastName) {
      Alert.alert("Last Name Required", "Please enter your last name");
      return;
    }
    if (!nameRegex.test(lastName)) {
      Alert.alert("Invalid Last Name", "Last name can only contain letters and spaces");
      return;
    }

    // Validate email — required, with domain format checking
    const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!formData.email?.trim()) {
      Alert.alert("Email Required", "Please enter your email address");
      return;
    }
    if (!emailRegex.test(formData.email)) {
      Alert.alert("Invalid Email", "Please enter a valid email address\n\nExample: user@gmail.com");
      return;
    }

    // Additional check for common typos in popular domains
    if (formData.email) {
      const email = formData.email.toLowerCase();
      const commonTypos = [
        { wrong: '@gail.', correct: '@gmail.' },
        { wrong: '@gmial.', correct: '@gmail.' },
        { wrong: '@yahooo.', correct: '@yahoo.' },
        { wrong: '@hotmial.', correct: '@hotmail.' },
        { wrong: '.con', correct: '.com' },
        { wrong: '.cmo', correct: '.com' },
        { wrong: '.ocm', correct: '.com' },
      ];

      for (const typo of commonTypos) {
        if (email.includes(typo.wrong)) {
          Alert.alert(
            "Check Email",
            `Did you mean ${email.replace(typo.wrong, typo.correct)}?\n\nPlease verify your email address.`
          );
          return;
        }
      }
    }


    if (!formData.whatsappNumber?.trim()) {
      Alert.alert("WhatsApp Number Required", "Please enter your WhatsApp number");
      return;
    }
    if (!/^\d{10}$/.test(formData.whatsappNumber)) {
      Alert.alert("Invalid Number", "WhatsApp number must be exactly 10 digits");
      return;
    }
    if (!/^[6-9]/.test(formData.whatsappNumber)) {
      Alert.alert("Invalid Number", "WhatsApp number must start with 6, 7, 8, or 9");
      return;
    }

    // Gender is required by the backend's saveUserProfile endpoint.
    if (!formData.gender) {
      Alert.alert("Gender Required", "Please select your gender");
      return;
    }
    // PAN is required; its format is checked here (verifying it stays a
    // separate, optional step).
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    const panNumber = (formData.panNumber || "").trim().toUpperCase();
    if (!panNumber) {
      Alert.alert("PAN Number Required", "Please enter your PAN number");
      return;
    }
    if (!panRegex.test(panNumber)) {
      Alert.alert("Invalid PAN", "Enter a valid PAN number, e.g. ABCDE1234F");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        userId: Number(userId),
        firstName: formData.firstName.trim(),
        lastName,
        email: formData.email,
        alternativeNumber: formData.alterMobileNumber,
        whatsappNumber: formData.whatsappNumber,
        gender: formData.gender,
        panNumber,
      };


      const responseData = await apiPost(
        `${PHYSICAL_GOLD_BASE_URL}/auth/saveUserProfile`,
        payload,
      );


      // Refresh profile data from API after save (quietly: the save itself worked)
      await fetchProfileData({ afterSave: true });

      setEditing(false);
      Alert.alert("Success", "Profile updated successfully");

      // Navigate back to checkout if returnTo is specified
      if (returnTo === 'PgCheckout') {
        setTimeout(() => {
          navigation.navigate('PgCheckout');
        }, 500);
      }
    } catch (e) {
      logger.error('[Profile] saveProfile failed:', e);
      Alert.alert("Error", e?.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  // ── Request account deletion — same process as the web: the request goes
  // to support by email (pre-filled with the user's ID and mobile number)
  // and is processed within 7 working days. ──
  const SUPPORT_EMAIL = "support@oxygold.ai";
  const sendDeletionRequest = async () => {
    const email = (formData.email || userEmail || "").trim();
    if (userId && email) {
      try {
        const res = await writeQuery({
          userId: Number(userId),
          email,
          query: `Account Deletion Request\n\nMobile: ${formData.mobileNumber || userPhone || "-"}\nReason: Requested via OXYGOLD mobile app`,
        });
        const ticketId = res?.randomTicketId || res?.ticketId || res?.id;
        Alert.alert(
          "Deletion Request Submitted",
          ticketId
            ? `Your account deletion request has been logged (Ticket: ${ticketId}). Our team will process it within 7 working days.`
            : "Your account deletion request has been submitted. Our team will process it within 7 working days.",
        );
        return;
      } catch {
        // Fall back to email if helpdesk ticket creation fails
      }
    }
    const name = [formData.firstName, formData.lastName].filter(Boolean).join(" ");
    const subject = "Request to delete my account";
    const body =
      "Hello OXYGOLD.AI Support,\n\nPlease delete my account and associated data.\n\n" +
      `User ID: ${userId}\n` +
      `Mobile Number: ${formData.mobileNumber || userPhone || "-"}\n` +
      (name ? `Name: ${name}\n` : "") +
      "\nThank you.";
    const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    try {
      await Linking.openURL(url);
    } catch (e) {
      Alert.alert(
        "Request Account Deletion",
        `Please email ${SUPPORT_EMAIL} from your registered email with the subject "${subject}" and include your User ID (${userId}) and mobile number.`,
      );
    }
  };

  const handleDeleteAccountPress = () => {
    Alert.alert(
      "Request Account Deletion",
      "Your account, order history and saved addresses will be permanently deleted. " +
        "This cannot be undone.\n\nWe'll process your request within 7 working days and confirm by email.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Send Request", style: "destructive", onPress: sendDeletionRequest },
      ],
    );
  };

  const handleLogoutPress = async () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          setLogoutLoading(true);
          try {
            const store = require("../../store/index").default;
            const navigationRef = {
              isReady: () => true,
              reset: navigation.reset,
            };

            await handleLogout({
              refreshToken,
              userId,
              store,
              navigationRef,
              onSuccess: () => {
              },
              onError: (error) => {
                Alert.alert(
                  "Logout Error",
                  error || "Failed to logout. Please try again."
                );
              },
            });
          } catch (error) {
            Alert.alert(
              "Error",
              error?.message || "An unexpected error occurred"
            );
          } finally {
            setLogoutLoading(false);
          }
        },
      },
    ]);
  };

  // ── Guest — not logged in, nothing to load ──
  if (!userId) {
    return (
      <PgLayout
        title="My Profile"
        showBack
        onBack={() => navigation.goBack()}
        hideLogo
        headerBg={pgTheme.colors.chromeSoft}
      >
        <View style={styles.guestWrap}>
          <View style={styles.guestIconWrap}>
            <Ionicons name="person-circle-outline" size={64} color={pgTheme.colors.brandGold} />
          </View>
          <Text style={styles.guestTitle}>You're not logged in</Text>
          <Text style={styles.guestSubtitle}>
            Login to view your profile, orders, wallet, and wishlist.
          </Text>
          <TouchableOpacity accessibilityRole="button"
            style={styles.guestLoginBtn}
            onPress={() => setShowGuestSheet(true)}
            activeOpacity={0.85}
          >
            <Text style={styles.guestLoginBtnText}>Login</Text>
          </TouchableOpacity>
        </View>

        <GuestLoginSheet
          lightActions
          visible={showGuestSheet}
          onClose={() => setShowGuestSheet(false)}
          onSuccess={() => setShowGuestSheet(false)}
        />
      </PgLayout>
    );
  }

  // ── Loading ──
  if (loading) {
    return (
      <PgLayout
        title="My Profile"
        showBack
        onBack={() => navigation.goBack()}
        hideLogo
        headerBg={pgTheme.colors.chromeSoft}
      >
        <PgLoader label="Loading profile..." />
      </PgLayout>
    );
  }

  const displayName =
    [formData.firstName, formData.lastName].filter(Boolean).join(" ") || "User";

  return (
    <PgLayout
      title="My Profile"
      showBack
      onBack={() => navigation.goBack()}
      hideLogo
      headerBg={pgTheme.colors.chromeSoft}
    >
      <View style={{ flex: 1 }}>
      {/* ── Profile Hero — fixed at the top, doesn't scroll away ── */}
      <View style={[styles.raisedSurface, styles.heroCard]}>
        <LinearGradient
          colors={HERO_BG}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroContent}
        >
          {/* Soft light and a fine gold ring on the right: decoration only. */}
          <View pointerEvents="none" style={[styles.heroGlow, styles.heroGlowBig]} />
          <View pointerEvents="none" style={[styles.heroGlow, styles.heroRing]} />
          <View style={styles.avatar}>
            <Image source={require("../../../assets/profieicon.png")} style={styles.avatarImg} resizeMode="cover" />
          </View>
          <View style={styles.heroInfo}>
            <Text accessibilityRole="header" style={styles.heroName} numberOfLines={2}>{displayName}</Text>
            {!!(formData.mobileNumber || userPhone) && (
              <View style={styles.heroContactRow}>
                <Ionicons name="call-outline" size={13} color={HERO_INK} />
                <Text style={styles.heroContact}>{formData.mobileNumber || userPhone}</Text>
              </View>
            )}
            {/* Real email only — no placeholder address when none is saved. */}
            {!!(formData.email || userEmail) && (
              <View style={styles.heroContactRow}>
                <Ionicons name="mail-outline" size={13} color={HERO_INK} />
                <Text style={styles.heroContact} numberOfLines={2}>
                  {formData.email || userEmail}
                </Text>
              </View>
            )}
            <View style={styles.idBadge}>
              <Text style={styles.idBadgeText}>ID {userId}</Text>
            </View>
          </View>
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel={editing ? "Cancel profile editing" : "Edit profile"}
            style={styles.heroEditBtn}
            onPress={() => setEditing(!editing)}
            activeOpacity={0.8}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          >
            <Ionicons
              name={editing ? "close" : "pencil-outline"}
              size={13}
              color={pgTheme.colors.onActionSecondary}
            />
            <Text style={styles.heroEditBtnText}>{editing ? "Cancel" : "Edit"}</Text>
          </TouchableOpacity>
        </LinearGradient>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── One cohesive panel: Summary, Info, Actions ── */}
        <FadeSlideIn delay={60}>
        {/* ── Account summary: one card, three equal columns (value · label) ── */}
        <View style={[styles.raisedSurface, styles.statsCard]}>
          {[
            SHOW_WALLET && {
              key: "wallet",
              value: `₹${Number(wallet).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              label: "Wallet",
              a11y: `Wallet balance ₹${Number(wallet).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, add money`,
              onPress: () => navigation.navigate("PgWallet", { userId }),
            },
            {
              key: "orders",
              value: String(ordersCount),
              label: "My Orders",
              a11y: `My orders, ${ordersCount}`,
              onPress: () => navigation.navigate("PgOrders", { userId }),
            },
            {
              key: "addresses",
              value: String(addressesCount),
              // No saved address yet: invite to add one instead of showing "0".
              addCta: addressesCount === 0,
              label: addressesCount === 1 || addressesCount === 0 ? "Address" : "Addresses",
              a11y: addressesCount > 0 ? `Saved addresses, ${addressesCount}` : "Add a delivery address",
              onPress: () => navigation.navigate("PgAddress", { userId }),
            },
          ].filter(Boolean).map((stat, i) => (
            <TouchableOpacity accessibilityRole="button"
              key={stat.key}
              accessibilityLabel={stat.a11y}
              style={[styles.statCol, i > 0 && styles.statDivider]}
              onPress={stat.onPress}
              activeOpacity={0.7}
            >
              {stat.addCta ? (
                <View style={styles.statAddRow}>
                  <Ionicons name="add-circle-outline" size={18} color={pgTheme.colors.goldDeep} />
                  <Text style={styles.statAddText}>Add</Text>
                </View>
              ) : (
                <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{stat.value}</Text>
              )}
              <View style={styles.statLabelRow}>
                <Text style={styles.statLabel} numberOfLines={1}>{stat.label}</Text>
                <Ionicons name="chevron-forward" size={12} color={T.faint} />
              </View>
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.raisedSurface, styles.panel]}>

        {/* ── Personal Information — plain white ── */}
        <View style={styles.section}>
          {/* One tappable row: opens / closes the personal details. */}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ expanded: showDetails }}
            accessibilityLabel={showDetails ? "Hide personal details" : "Show personal details"}
            style={styles.detailsToggle}
            onPress={() => {
              if (editing) return; // finish or cancel editing first
              setDetailsOpen((open) => !open);
            }}
            activeOpacity={0.75}
          >
            <View style={styles.detailsToggleIcon}>
              <Ionicons name="person-outline" size={17} color={pgTheme.colors.accentGoldInk} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text accessibilityRole="header" style={styles.cardTitle}>Personal Details</Text>
              <Text style={styles.sectionSubtitle}>Name, contact & KYC information</Text>
            </View>
            {!editing && (
              <Ionicons name={showDetails ? "chevron-up" : "chevron-down"} size={18} color={T.faint} />
            )}
          </TouchableOpacity>

          {showDetails && (
          <View style={styles.detailsBody}>

          <InfoRow
            label="First Name" icon="person-outline"
            required
            editing={editing}
            value={formData.firstName}
            fieldKey="firstName"
            onFieldChange={handleFieldChange}
            onAdd={startEditing}
            placeholder="Enter first name"
          />
          <InfoRow
            label="Last Name" icon="person-outline"
            required
            editing={editing}
            value={formData.lastName}
            fieldKey="lastName"
            onFieldChange={handleFieldChange}
            onAdd={startEditing}
            placeholder="Enter last name"
          />

          {editing ? (
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>
                Gender<Text style={styles.fieldLabelRequired}> *</Text>
              </Text>
              <View style={styles.genderSeg}>
                {["male", "female"].map((g) => {
                  const active = formData.gender === g;
                  return (
                    <TouchableOpacity accessibilityRole="button"
                      key={g}
                      style={[styles.genderSegBtn, active && styles.genderSegBtnActive]}
                      onPress={() => setFormData({ ...formData, gender: g })}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name={g === "male" ? "male-outline" : "female-outline"}
                        size={16}
                        color={active ? pgTheme.colors.goldInk : T.subtle}
                      />
                      <Text style={[styles.genderSegText, active && styles.genderSegTextActive]}>
                        {g === "male" ? "Male" : "Female"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : (
            <View style={[styles.infoRow, styles.infoRowDivider]}>
              <View style={styles.infoRowLeft}>
                <Ionicons name="male-female-outline" size={16} color={pgTheme.colors.accentGold} importantForAccessibility="no" />
                <Text style={styles.infoLabel}>Gender</Text>
              </View>
              {formData.gender ? (
                <Text style={styles.infoValue}>{formData.gender === "male" ? "Male" : "Female"}</Text>
              ) : (
                <View style={styles.infoValueRow}>
                  <AddLink label="Gender" onPress={startEditing} />
                </View>
              )}
            </View>
          )}

          {/* Same number as the card above: the saved mobile, else the login number. */}
          <InfoRow label="Primary Mobile" icon="call-outline" editing={editing} editable={false} value={formData.mobileNumber || userPhone} />
          <InfoRow
            label="WhatsApp Number" icon="logo-whatsapp"
            required
            editing={editing}
            value={formData.whatsappNumber}
            fieldKey="whatsappNumber"
            onFieldChange={handleFieldChange}
            onAdd={startEditing}
            keyboardType="phone-pad"
            maxLength={10}
            placeholder="10-digit WhatsApp number"
          />
          <InfoRow
            label="Email" icon="mail-outline"
            required
            editing={editing}
            value={formData.email}
            fieldKey="email"
            onFieldChange={handleFieldChange}
            onAdd={startEditing}
            placeholder="name@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <InfoRow
            label="PAN Number" icon="card-outline"
            required
            last
            editing={editing}
            value={formData.panNumber}
            fieldKey="panNumber"
            onFieldChange={handlePanChange}
            onAdd={startEditing}
            placeholder="ABCDE1234F"
            autoCapitalize="characters"
            maxLength={10}
            verified={panVerified}
          />
          {editing && /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test((formData.panNumber || "").trim()) && !panVerified && (
            <TouchableOpacity
              accessibilityRole="button"
              style={{
                alignSelf: "flex-start",
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                marginTop: 4,
                marginBottom: 8,
                height: pgTheme.button.height.sm,
                paddingHorizontal: pgTheme.button.paddingX.sm,
                borderRadius: pgTheme.button.radius,
                backgroundColor: pgTheme.colors.actionSecondaryBg,
              }}
              disabled={verifyingPan}
              onPress={async () => {
                if (!formData.firstName?.trim() || !formData.lastName?.trim()) {
                  Alert.alert("Name Required", "Please enter your First and Last Name before verifying PAN.");
                  return;
                }
                setVerifyingPan(true);
                try {
                  await verifyPan({
                    pan: formData.panNumber.trim().toUpperCase(),
                    firstName: formData.firstName.trim(),
                    lastName: formData.lastName.trim(),
                  });
                  setPanVerified(true);
                  Alert.alert("PAN Verified", "Your PAN details have been verified.");
                } catch (err) {
                  Alert.alert("Verification Failed", err?.message || "Unable to verify PAN.");
                } finally {
                  setVerifyingPan(false);
                }
              }}
            >
              {verifyingPan ? (
                <ActivityIndicator size="small" color={T.gold} />
              ) : (
                <Ionicons name="shield-checkmark-outline" size={15} color={T.gold} />
              )}
              <Text style={{ fontSize: pgTheme.button.fontSize.sm, fontWeight: pgTheme.button.fontWeight, color: pgTheme.colors.onActionSecondary }}>
                {verifyingPan ? "Verifying PAN..." : "Verify PAN"}
              </Text>
            </TouchableOpacity>
          )}

          {editing && (
            <View style={styles.editActionsRow}>
              <TouchableOpacity accessibilityRole="button"
                style={styles.cancelBtn}
                onPress={() => setEditing(false)}
                disabled={saving}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button"
                style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                onPress={handleSaveProfile}
                disabled={saving}
                activeOpacity={0.85}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={pgTheme.colors.goldInk} />
                ) : (
                  <Text style={styles.saveBtnText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
          </View>
          )}
        </View>

        </View>
        {/* ── Quick Actions + Policies: two grouped lists (one card each, hairline rows) ── */}
        {(() => {
          const links = [
            {
              icon: "sparkles-outline",
              label: "Campaigns & Lucky Draw",
              sub: "Join active gold campaigns & draws",
              onPress: () => navigation.navigate("PgCampaigns"),
            },
            {
              icon: "trophy-outline",
              label: "My Entries & Prizes",
              sub: "View prizes & claim rewards",
              onPress: () => navigation.navigate("PgRewards"),
            },
            {
              icon: "headset-outline",
              label: "Help & Support",
              onPress: () => navigation.navigate("PgSupport"),
            },
            {
              icon: "shield-checkmark-outline",
              label: "Privacy Policy",
              onPress: () => navigation.navigate("PgPrivacyPolicy"),
            },
            {
              icon: "document-text-outline",
              label: "Terms & Conditions",
              onPress: () => navigation.navigate("PgTerms"),
            },
            {
              icon: "cube-outline",
              label: "Shipping Policy",
              onPress: () => navigation.navigate("PgShippingPolicy"),
            },
            {
              icon: "close-circle-outline",
              label: "Cancellation Policy",
              onPress: () => navigation.navigate("PgCancellationPolicy"),
            },
            {
              icon: "help-circle-outline",
              label: "FAQs",
              onPress: () => navigation.navigate("PgFAQ"),
            },
            {
              icon: "settings-outline",
              label: "Cookie Policy",
              onPress: () => navigation.navigate("PgCookiePolicy"),
            },
          ];
          const groups = [
            ["Quick Actions", links.slice(0, 3)],
            ["Policies & FAQs", links.slice(3)],
          ];
          return groups.map(([title, items]) => (
            <View key={title} style={styles.quickActions}>
              <SectionHead title={title} />
              <View style={[styles.raisedSurface, styles.linkGroup]}>
                {items.map((item, i) => (
                  <TouchableOpacity accessibilityRole="button"
                    key={item.label}
                    style={[styles.linkRow, i > 0 && styles.linkRowDivider]}
                    onPress={item.onPress}
                    activeOpacity={0.7}
                  >
                    <View style={styles.linkIconBox}>
                      <Ionicons name={item.icon} size={15} color={T.gold} />
                    </View>
                    <Text style={styles.linkRowText}>{item.label}</Text>
                    <Ionicons name="chevron-forward" size={16} color={T.faint} />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ));
        })()}

        </FadeSlideIn>

        {/* ── Logout — clean outlined pill, outside the panel ── */}
        <FadeSlideIn delay={80}>
        <TouchableOpacity accessibilityRole="button"
          style={[styles.logoutBtn, logoutLoading && styles.logoutBtnDisabled]}
          onPress={handleLogoutPress}
          disabled={logoutLoading}
          activeOpacity={0.75}
        >
          {logoutLoading ? (
            <ActivityIndicator size="small" color={T.danger} />
          ) : (
            <>
              <Ionicons name="log-out-outline" size={17} color={T.danger} />
              <Text style={styles.logoutBtnText}>Logout</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button"
          style={styles.deleteAccountBtn}
          onPress={handleDeleteAccountPress}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="trash-outline" size={13} color={T.subtle} />
          <Text style={styles.deleteAccountText}>Request Account Deletion</Text>
        </TouchableOpacity>
        </FadeSlideIn>
      </ScrollView>
      </View>
    </PgLayout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
// Profile banner: light champagne gold (Home colour direction), dark brown text.
const HERO_BG = ["#FCF6EA", "#F6E8C9", "#EDD8A8"];
const HERO_INK = pgTheme.colors.goldInk; // icons on champagne
const HERO_LINE = "#E8D3A2";

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: pgTheme.layout.gutter, paddingTop: pgTheme.space.md, paddingBottom: pgTheme.space.xl },

  // Flat white cards on the white page: one hairline outline, no shadow.
  raisedSurface: {
    backgroundColor: pgTheme.colors.cardBg,
    borderRadius: pgTheme.radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.dividerLine,
  },
  panel: {
    padding: pgTheme.spacing.cardPadding,
    marginTop: pgTheme.spacing.betweenSections,
  },

  // ── Hairline between sections inside the panel ──

  heroCard: { marginHorizontal: 0, marginTop: 0, borderWidth: 0, borderRadius: 0, backgroundColor: "transparent", overflow: "hidden", borderBottomLeftRadius: pgTheme.radius.sheet, borderBottomRightRadius: pgTheme.radius.sheet },
  heroContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: pgTheme.spacing.screen,
    paddingTop: pgTheme.space.md,
    paddingBottom: pgTheme.space.xl,
    overflow: "hidden",
  },
  heroGlow: { position: "absolute", borderRadius: 999 },
  heroGlowBig: { width: 200, height: 200, right: -70, top: -80, backgroundColor: "rgba(255,255,255,0.45)" },
  heroRing: { width: 150, height: 150, right: -40, bottom: -95, borderWidth: 1, borderColor: "rgba(184,134,11,0.22)" },

  // ── Guest state — not logged in ──
  guestWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: pgTheme.space.xxl,
  },
  guestIconWrap: { marginBottom: pgTheme.space.lg },
  guestTitle: { ...pgTheme.textStyles.section, marginBottom: 6 },
  guestSubtitle: {
    fontSize: pgTheme.type.body.fontSize,
    color: T.subtle,
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 22,
  },
  guestLoginBtn: {
    backgroundColor: pgTheme.colors.actionPrimary,
    borderRadius: pgTheme.button.radius,
    paddingHorizontal: pgTheme.space.xxl,
    height: pgTheme.button.height.lg,
    justifyContent: "center",
  },
  guestLoginBtnText: { color: pgTheme.colors.onActionPrimary, fontSize: pgTheme.button.fontSize.lg, fontWeight: pgTheme.button.fontWeight },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#C9A24A", // gold ring
    backgroundColor: "#FFFFFF",
  },
  avatarImg: { width: 60, height: 60 },
  heroInfo: { flex: 1, minWidth: 0 },
  heroName: {
    fontSize: pgTheme.font.section,
    fontWeight: pgTheme.weight.bold,
    color: pgTheme.colors.textTitle,
    marginBottom: 2,
    letterSpacing: -0.2,
  },
  heroContactRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 },
  heroContact: { flexShrink: 1, fontSize: pgTheme.font.caption, color: pgTheme.colors.textBody },
  idBadge: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.75)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.goldEdge,
    borderRadius: pgTheme.radius.badge,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 8,
  },
  idBadgeText: { fontSize: pgTheme.font.micro, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.goldInk, letterSpacing: 0.3 },
  heroEditBtn: {
    alignSelf: "flex-start", // top-right corner, level with the name
    marginTop: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.xs,
    // Secondary small button: flat champagne, 34dp.
    borderRadius: pgTheme.button.radius,
    backgroundColor: "#FFFFFF",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.goldEdge,
    height: pgTheme.button.height.sm,
    paddingHorizontal: pgTheme.button.paddingX.sm,
  },
  heroEditBtnText: { fontSize: pgTheme.button.fontSize.sm, fontWeight: pgTheme.button.fontWeight, color: pgTheme.colors.onActionSecondary },

  statsCard: { flexDirection: "row", paddingVertical: pgTheme.spacing.cardPadding },
  statCol: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: pgTheme.space.xs,
  },
  statDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: pgTheme.colors.divider },
  statValue: { fontSize: pgTheme.font.section, fontWeight: pgTheme.weight.bold, color: pgTheme.colors.textTitle, fontVariant: ["tabular-nums"], letterSpacing: -0.2 },
  statLabelRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  statAddRow: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 24 },
  statAddText: { fontSize: pgTheme.font.title, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.accentGoldInk },
  statLabel: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.medium, color: pgTheme.colors.textCaption },

  // ── Section — no extra card, lives inside the shared panel ──
  section: { marginBottom: pgTheme.space.xs },
  sectionHead: { marginBottom: pgTheme.space.sm },
  sectionTitle: { ...pgTheme.textStyles.section, letterSpacing: -0.2 }, // page section heading
  cardTitle: pgTheme.textStyles.title, // heading inside a card
  detailsToggle: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.md, minHeight: pgTheme.layout.touchTarget },
  detailsToggleIcon: {
    width: 36,
    height: 36,
    borderRadius: pgTheme.radius.round,
    backgroundColor: pgTheme.colors.accentTint,
    alignItems: "center",
    justifyContent: "center",
  },
  detailsBody: {
    marginTop: pgTheme.space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: pgTheme.colors.dividerLine,
  },
  sectionSubtitle: { ...pgTheme.textStyles.caption, marginTop: 2 },

  // ── Info list — one row per field ──
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    paddingVertical: pgTheme.space.md,
  },
  infoRowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.divider },
  infoRowLeft: { flexDirection: "row", alignItems: "center", gap: 10, maxWidth: "50%" },
  infoLabel: {
    fontSize: pgTheme.font.body,
    fontWeight: pgTheme.weight.regular,
    color: pgTheme.colors.textCaption,
    flexShrink: 1,
  },
  fieldLabelRequired: { color: T.danger },
  infoValueRow: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6 },
  infoValue: {
    flexShrink: 1,
    fontSize: pgTheme.font.body,
    fontWeight: pgTheme.weight.medium,
    color: pgTheme.colors.textTitle,
    textAlign: "right",
  },
  addLink: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 2 },
  addLinkText: { fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.accentGoldInk },
  infoValueEmpty: { fontWeight: "400", color: T.faint, fontStyle: "italic" },
  verifiedBadge: { flexDirection: "row", alignItems: "center", gap: 3, flexShrink: 0 },
  verifiedBadgeText: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.positive },
  infoInput: {
    flex: 1,
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "500",
    color: T.ink,
    paddingVertical: pgTheme.space.sm,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: T.divider,
    borderRadius: pgTheme.radius.input,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  infoInputFocused: {
    borderColor: T.gold,
    borderWidth: 1.5,
    backgroundColor: pgTheme.colors.bg,
  },
  // Edit form — stacked fields
  field: { marginBottom: 14 },
  fieldLabel: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.textBody, marginBottom: 6 },
  fieldInput: {
    height: 46,
    borderRadius: pgTheme.radius.input,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    backgroundColor: pgTheme.colors.bgSubtle,
    paddingHorizontal: pgTheme.space.md,
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: "500",
    color: T.ink,
  },
  fieldInputFocused: { borderColor: pgTheme.colors.primary, backgroundColor: pgTheme.colors.bg },
  fieldInputDisabled: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  fieldDisabledText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "500", color: T.subtle },
  genderSeg: { flexDirection: "row", gap: 10 },
  genderSegBtn: {
    flex: 1,
    height: 46,
    borderRadius: pgTheme.radius.input,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    backgroundColor: pgTheme.colors.bgSubtle,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  genderSegBtnActive: { backgroundColor: pgTheme.colors.primaryTint, borderColor: pgTheme.colors.primaryBorder },
  genderSegText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: T.subtle },
  genderSegTextActive: { color: pgTheme.colors.goldInk },

  // Edit mode actions — Cancel (outlined) + Save (filled), side by side
  // Cancel = secondary (champagne), Save = primary (maroon); both 46dp, flat.
  editActionsRow: { flexDirection: "row", gap: pgTheme.space.sm, marginTop: pgTheme.space.lg },
  cancelBtn: {
    flex: 1,
    borderRadius: pgTheme.button.radius,
    height: pgTheme.button.height.lg,
    backgroundColor: pgTheme.colors.actionSecondaryBg,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: { fontSize: pgTheme.button.fontSize.lg, fontWeight: pgTheme.button.fontWeight, color: pgTheme.colors.onActionSecondary },
  saveBtn: {
    flex: 1,
    backgroundColor: pgTheme.colors.actionPrimary,
    borderRadius: pgTheme.button.radius,
    height: pgTheme.button.height.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnDisabled: { opacity: 0.65 },
  saveBtnText: { fontSize: pgTheme.button.fontSize.lg, fontWeight: pgTheme.button.fontWeight, color: pgTheme.colors.onActionPrimary },

  quickActions: { marginTop: pgTheme.spacing.betweenSections },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.md,
    minHeight: pgTheme.layout.touchTarget,
    paddingHorizontal: pgTheme.spacing.cardPadding,
    paddingVertical: pgTheme.space.sm,
  },
  linkGroup: { paddingVertical: 2 },
  linkRowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: pgTheme.colors.divider },
  linkIconBox: {
    width: 32,
    height: 32,
    borderRadius: pgTheme.radius.round, // icon circle
    backgroundColor: pgTheme.colors.accentTint,
    justifyContent: "center",
    alignItems: "center",
  },
  linkRowText: { flex: 1, fontSize: pgTheme.font.body, fontWeight: pgTheme.weight.medium, color: pgTheme.colors.textTitle },

  // ── Logout — clean outlined secondary button, not visually dominant ──
  logoutBtn: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    // Flat light-red button (no border), standard large size.
    borderRadius: pgTheme.button.radius,
    backgroundColor: pgTheme.colors.negativeTint,
    height: pgTheme.button.height.lg,
    marginTop: pgTheme.space.sm,
    marginBottom: pgTheme.space.sm,
  },
  logoutBtnDisabled: { opacity: 0.6 },
  logoutBtnText: { fontSize: pgTheme.button.fontSize.lg, fontWeight: pgTheme.button.fontWeight, color: pgTheme.colors.negative },
  deleteAccountBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 10,
    marginBottom: pgTheme.space.sm,
  },
  deleteAccountText: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.medium, color: pgTheme.colors.textCaption, textDecorationLine: "underline" },
});

export default PgProfileScreen;
