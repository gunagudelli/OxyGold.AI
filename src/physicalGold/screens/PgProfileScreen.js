import * as pgTheme from "../theme";
import React, { useState, useEffect, useCallback } from "react";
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
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSelector, useDispatch } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import {
  selectUserId,
  selectUserEmail,
  selectUserPhone,
  selectAccessToken,
  selectRefreshToken,
} from "../../store/authSlice";
import { apiGet, apiPost } from "../../services/apiClient";
import { handleLogout } from "../../services/logoutService";
import { PHYSICAL_GOLD_BASE_URL } from "../../constants/api";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import FadeSlideIn from "../components/FadeSlideIn";
import GuestLoginSheet from "../components/GuestLoginSheet";
import { getUserOrders, getUserAddresses, verifyPan, writeQuery } from "../api/physicalGoldApi";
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
const SectionHead = ({ title, subtitle }) => (
  <View style={styles.sectionHead}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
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
  ({ label, required, value, placeholder, editing, editable = true, fieldKey, onFieldChange, last, verified, ...inputProps }) => {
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
        <Text style={styles.infoLabel}>
          {label}
          {required && <Text style={styles.fieldLabelRequired}> *</Text>}
        </Text>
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
          <Text style={[styles.infoValue, !value && styles.infoValueEmpty]}>
            {value || "Not provided"}
          </Text>
          {verified && value && (
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark-circle" size={12} color={T.gold} />
              <Text style={styles.verifiedBadgeText}>Verified</Text>
            </View>
          )}
        </View>
      )}
    </View>
    );
  },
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
  const [saving, setSaving] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [formData, setFormData] = useState({});
  // Stable across renders (functional update, no `formData` in the
  // dependency array) — this is what InfoRow relies on to stay memoized.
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

  const fetchProfileData = async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);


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

      // Required: first name, last name, gender, WhatsApp number and email
      // (mobile is the login number). PAN is optional. WhatsApp is read from
      // what the server has saved, not the pre-filled form value.
      const hasFirstName = !!formFields.firstName;
      const hasLastName = !!formFields.lastName;
      const hasEmail = !!formFields.email;
      const hasGender = !!formFields.gender;
      const hasWhatsapp = !!(profileData.whatsappNumber || profileData.whatsAppNumber);

      // Show message if any required field is missing
      if (!hasFirstName || !hasLastName || !hasEmail || !hasGender || !hasWhatsapp) {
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

      if (SHOW_WALLET) try {
        const walletData = await apiGet(
          `${PHYSICAL_GOLD_BASE_URL}/wallet/getWallet/${userId}`,
        );
        setWallet(walletData?.data?.balance || walletData?.balance || 0);
      } catch (e) {}

      // Quick-stats counts for the profile header tiles — best-effort, read-only.
      const [ordersRes, addressesRes] = await Promise.allSettled([
        getUserOrders(userId),
        getUserAddresses(userId),
      ]);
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
      if (e?.status === 404) {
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
      } else if (e?.status >= 500) {
        // Only show error for actual server errors
        Alert.alert("Error", "Server error. Please try again later.");
      }
      // For other errors, silently handle and show empty profile
    } finally {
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
    // PAN is optional and saved as-is (no verification) — only its format is
    // checked when one is entered.
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    const panNumber = (formData.panNumber || "").trim().toUpperCase();
    if (panNumber && !panRegex.test(panNumber)) {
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


      // Refresh profile data from API after save
      await fetchProfileData();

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
  const SUPPORT_EMAIL = "support@askoxy.ai";
  const sendDeletionRequest = async () => {
    const email = (formData.email || userEmail || "").trim();
    if (userId && email) {
      try {
        const res = await writeQuery({
          userId: Number(userId),
          email,
          query: `Account Deletion Request\n\nMobile: ${formData.mobileNumber || userPhone || "-"}\nReason: Requested via OxyGold mobile app`,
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
      <FadeSlideIn style={[styles.raisedSurface, styles.heroCard]}>
        <LinearGradient
          colors={[pgTheme.colors.chrome, pgTheme.colors.chromeSoft]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroContent}
        >
          <View style={styles.avatar}>
            <Image source={require("../../../assets/profieicon.png")} style={styles.avatarImg} resizeMode="cover" />
          </View>
          <View style={styles.heroInfo}>
            <Text accessibilityRole="header" style={styles.heroName} numberOfLines={2}>{displayName}</Text>
            {!!(formData.mobileNumber || userPhone) && (
              <View style={styles.heroContactRow}>
                <Ionicons name="call-outline" size={13} color={pgTheme.colors.primaryBorder} />
                <Text style={styles.heroContact}>{formData.mobileNumber || userPhone}</Text>
              </View>
            )}
            <View style={styles.heroContactRow}>
              <Ionicons name="mail-outline" size={13} color={pgTheme.colors.primaryBorder} />
              <Text style={styles.heroContact} numberOfLines={2}>
                {formData.email || userEmail || "user@example.com"}
              </Text>
            </View>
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
              color={pgTheme.colors.goldInk}
            />
            <Text style={styles.heroEditBtnText}>{editing ? "Cancel" : "Edit"}</Text>
          </TouchableOpacity>
        </LinearGradient>
      </FadeSlideIn>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── One cohesive panel: Summary, Info, Actions ── */}
        <FadeSlideIn delay={60}>
        {/* ── Account Summary — light gold tint, like Home's sections ── */}
        <View style={styles.statsRow}>
          {SHOW_WALLET && (
            <TouchableOpacity accessibilityRole="button"
              style={[styles.raisedSurface, styles.statCol]}
              onPress={() => navigation.navigate("PgWallet", { userId })}
              activeOpacity={0.7}
            >
              <View style={styles.statIconBox}>
                <Ionicons name="wallet-outline" size={16} color={T.gold} />
              </View>
              <View style={styles.statCopy}>
                <Text style={styles.statValue} numberOfLines={1}>
                  ₹{Number(wallet).toLocaleString("en-IN")}
                </Text>
                <Text style={styles.statLabel} numberOfLines={1}>Wallet · Add</Text>
              </View>
              <Ionicons name="chevron-forward" size={14} color={T.faint} />
            </TouchableOpacity>
          )}

          <TouchableOpacity accessibilityRole="button"
            style={[styles.raisedSurface, styles.statCol]}
            onPress={() => navigation.navigate("PgOrders", { userId })}
            activeOpacity={0.7}
          >
            <View style={styles.statIconBox}>
              <Ionicons name="receipt-outline" size={16} color={T.gold} />
            </View>
            <View style={styles.statCopy}>
              <Text style={styles.statValue} numberOfLines={1}>{ordersCount}</Text>
              <Text style={styles.statLabel}>My Orders</Text>
            </View>
            <Ionicons name="chevron-forward" size={14} color={T.faint} />
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button"
            style={[styles.raisedSurface, styles.statCol, { flexBasis: "100%" }]}
            onPress={() => navigation.navigate("PgAddress", { userId })}
            activeOpacity={0.7}
          >
            <View style={styles.statIconBox}>
              <Ionicons name="location-outline" size={16} color={T.gold} />
            </View>
            <View style={styles.statCopy}>
              <Text style={[styles.statValue, { fontSize: 14 }]} numberOfLines={1}>
                {addressesCount > 0 ? `Saved Addresses (${addressesCount})` : "Delivery Addresses"}
              </Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                {primaryAddressText || "Tap to add a delivery address"}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={14} color={T.faint} />
          </TouchableOpacity>
        </View>

        <View style={[styles.raisedSurface, styles.panel]}>

        {/* ── Personal Information — plain white ── */}
        <View style={styles.section}>
          <SectionHead
            title="Personal Information"
            subtitle="Your personal, contact & KYC information"
          />

          <InfoRow
            label="First Name"
            required
            editing={editing}
            value={formData.firstName}
            fieldKey="firstName"
            onFieldChange={handleFieldChange}
            placeholder="Enter first name"
          />
          <InfoRow
            label="Last Name"
            required
            editing={editing}
            value={formData.lastName}
            fieldKey="lastName"
            onFieldChange={handleFieldChange}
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
                <Text style={styles.infoLabel}>
                  Gender<Text style={styles.fieldLabelRequired}> *</Text>
                </Text>
              </View>
              <Text style={[styles.infoValue, !formData.gender && styles.infoValueEmpty]}>
                {formData.gender ? (formData.gender === "male" ? "Male" : "Female") : "Not provided"}
              </Text>
            </View>
          )}

          <InfoRow label="Primary Mobile" editing={editing} editable={false} value={formData.mobileNumber} />
          <InfoRow
            label="WhatsApp Number"
            required
            editing={editing}
            value={formData.whatsappNumber}
            fieldKey="whatsappNumber"
            onFieldChange={handleFieldChange}
            keyboardType="phone-pad"
            maxLength={10}
            placeholder="10-digit WhatsApp number"
          />
          <InfoRow
            label="Email"
            required
            editing={editing}
            value={formData.email}
            fieldKey="email"
            onFieldChange={handleFieldChange}
            placeholder="name@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <InfoRow
            label="PAN Number (Optional)"
            last
            editing={editing}
            value={formData.panNumber}
            fieldKey="panNumber"
            onFieldChange={handlePanChange}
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
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: pgTheme.radius.sm,
                backgroundColor: T.goldTint,
                borderWidth: 1,
                borderColor: T.goldBorder,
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
              <Text style={{ fontSize: 12, fontWeight: "700", color: T.gold }}>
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

        </View>
        {/* ── Quick Actions ── */}
        <View style={styles.quickActions}>
          <SectionHead title="Quick Actions" />
          {[
            {
              icon: "sparkles-outline",
              label: "Campaigns & Lucky Draw",
              sub: "Join active gold campaigns & draws",
              onPress: () => navigation.navigate("PgCampaigns"),
            },
            {
              icon: "trophy-outline",
              label: "My Rewards & Entries",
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
          ].map((item) => (
            <TouchableOpacity accessibilityRole="button"
              key={item.label}
              style={[styles.raisedSurface, styles.linkRow]}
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
const styles = StyleSheet.create({
  scroll: { paddingHorizontal: pgTheme.layout.gutter, paddingTop: pgTheme.space.md, paddingBottom: pgTheme.space.xl, backgroundColor: pgTheme.colors.background },

  raisedSurface: {
    backgroundColor: T.surface,
    borderRadius: pgTheme.radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.border,
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.11,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  panel: {
    padding: pgTheme.space.lg,
    marginTop: pgTheme.space.md,
  },

  // ── Hairline between sections inside the panel ──
  hairline: { height: 1, backgroundColor: T.divider, marginVertical: 18 },

  heroCard: { marginHorizontal: pgTheme.layout.gutter, marginTop: pgTheme.space.md, borderWidth: 0 },
  heroContent: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: pgTheme.space.sm,
    borderRadius: pgTheme.radius.lg,
    padding: pgTheme.space.md,
  },

  // ── Guest state — not logged in ──
  guestWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: pgTheme.space.xxl,
  },
  guestIconWrap: { marginBottom: pgTheme.space.lg },
  guestTitle: { fontSize: pgTheme.type.heading.fontSize, fontWeight: "600", color: T.ink, marginBottom: 6 },
  guestSubtitle: {
    fontSize: pgTheme.type.body.fontSize,
    color: T.subtle,
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 22,
  },
  guestLoginBtn: {
    backgroundColor: pgTheme.colors.offerBg,
    borderRadius: pgTheme.radius.md,
    paddingHorizontal: pgTheme.space.xxl,
    paddingVertical: 13,
  },
  guestLoginBtnText: { color: pgTheme.colors.goldInk, fontSize: pgTheme.type.price.fontSize, fontWeight: "600" },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: pgTheme.colors.onDarkText,
  },
  avatarImg: { width: 52, height: 52 },
  heroInfo: { flex: 1, minWidth: 0 },
  heroName: {
    fontSize: pgTheme.type.heading.fontSize,
    fontWeight: "700",
    color: pgTheme.colors.onPrimary,
    marginBottom: 2,
    letterSpacing: -0.2,
  },
  heroContactRow: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.xs, marginTop: 2 },
  heroContact: { flexShrink: 1, fontSize: pgTheme.type.small.fontSize, color: pgTheme.colors.primaryBorder },
  idBadge: {
    alignSelf: "flex-start",
    backgroundColor: pgTheme.colors.onDarkBorder,
    borderRadius: pgTheme.radius.md,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginTop: 6,
  },
  idBadgeText: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "600", color: pgTheme.colors.onPrimary, letterSpacing: 0.2 },
  heroEditBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.xs,
    borderRadius: pgTheme.radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.primaryBorder,
    backgroundColor: pgTheme.colors.champagne,
    minHeight: 36,
    paddingHorizontal: pgTheme.space.sm,
    paddingVertical: pgTheme.space.xs,
  },
  heroEditBtnText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "500", color: pgTheme.colors.goldInk },

  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: pgTheme.space.sm },
  statCol: {
    flexGrow: 1,
    flexBasis: 130,
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.xs,
    padding: pgTheme.space.sm,
  },
  statCopy: { flex: 1, minWidth: 0 },
  statIconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: pgTheme.colors.primaryTint,
    justifyContent: "center",
    alignItems: "center",
  },
  statIconBoxWallet:    { backgroundColor: pgTheme.colors.offerBg },
  statIconBoxOrders:    { backgroundColor: pgTheme.colors.primaryTint },
  statIconBoxAddresses: { backgroundColor: pgTheme.colors.bgSubtle },
  statLabel: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "500", color: T.subtle },
  statValue: { fontSize: pgTheme.type.heading.fontSize, fontWeight: "700", color: T.ink, fontVariant: ["tabular-nums"] },

  // ── Section — no extra card, lives inside the shared panel ──
  section: { marginBottom: pgTheme.space.xs },
  sectionHead: { marginBottom: pgTheme.space.sm },
  sectionTitle: { fontSize: pgTheme.type.title.fontSize, fontWeight: "700", color: T.ink },
  sectionSubtitle: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "400", color: T.subtle, marginTop: 2 },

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
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "400",
    color: T.subtle,
    flexShrink: 1,
  },
  fieldLabelRequired: { color: T.danger },
  infoValueRow: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6 },
  infoValue: {
    flexShrink: 1,
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "500",
    color: T.ink,
    textAlign: "right",
  },
  infoValueEmpty: { fontWeight: "400", color: T.faint, fontStyle: "italic" },
  verifiedBadge: { flexDirection: "row", alignItems: "center", gap: 3, flexShrink: 0 },
  verifiedBadgeText: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "600", color: T.gold },
  infoInput: {
    flex: 1,
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "500",
    color: T.ink,
    paddingVertical: pgTheme.space.sm,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: T.divider,
    borderRadius: pgTheme.radius.sm,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  infoInputFocused: {
    borderColor: T.gold,
    borderWidth: 1.5,
    backgroundColor: pgTheme.colors.bg,
  },
  genderRow: { flexDirection: "row", gap: pgTheme.space.sm },
  // Edit form — stacked fields
  field: { marginBottom: 14 },
  fieldLabel: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: T.subtle, marginBottom: 6 },
  fieldInput: {
    height: 46,
    borderRadius: 10,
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
    borderRadius: 10,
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
  genderOption: {
    backgroundColor: T.bg,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 13,
    alignItems: "center",
    borderWidth: 1,
    borderColor: T.divider,
    justifyContent: "center",
  },
  genderOptionActive: {
    backgroundColor: T.goldTint,
    borderColor: T.goldBorder,
  },
  genderOptionText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "500", color: T.subtle },
  genderOptionTextActive: { color: T.gold, fontWeight: "600" },

  // Edit mode actions — Cancel (outlined) + Save (filled), side by side
  editActionsRow: { flexDirection: "row", gap: 10, marginTop: 18 },
  cancelBtn: {
    flex: 1,
    borderRadius: pgTheme.radius.md,
    height: 44,
    borderWidth: 1,
    borderColor: pgTheme.colors.goldAccent,
    backgroundColor: T.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: pgTheme.colors.goldInk },
  saveBtn: {
    flex: 1,
    backgroundColor: pgTheme.colors.offerBg,
    borderRadius: pgTheme.radius.md,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnDisabled: { opacity: 0.65 },
  saveBtnText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: pgTheme.colors.goldInk },

  quickActions: { marginTop: pgTheme.space.lg },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.md,
    minHeight: pgTheme.layout.touchTarget,
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: pgTheme.space.sm,
    marginBottom: pgTheme.space.sm,
    borderRadius: pgTheme.radius.md,
    elevation: 1,
  },
  linkIconBox: {
    width: 32,
    height: 32,
    borderRadius: pgTheme.radius.lg,
    backgroundColor: pgTheme.colors.primaryTint,
    justifyContent: "center",
    alignItems: "center",
  },
  linkRowText: { flex: 1, fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: T.ink },

  // ── Logout — clean outlined secondary button, not visually dominant ──
  logoutBtn: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: pgTheme.colors.dangerBorder,
    backgroundColor: pgTheme.colors.dangerTint,
    minHeight: pgTheme.layout.touchTarget,
    paddingVertical: pgTheme.space.sm,
    marginTop: pgTheme.space.sm,
    marginBottom: pgTheme.space.sm,
  },
  logoutBtnDisabled: { opacity: 0.6 },
  logoutBtnText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: T.danger },
  deleteAccountBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 10,
    marginBottom: pgTheme.space.sm,
  },
  deleteAccountText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "500", color: T.subtle, textDecorationLine: "underline" },
});

export default PgProfileScreen;
