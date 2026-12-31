import * as pgTheme from "../theme";
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Alert,
  Modal,
  FlatList,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  useWindowDimensions,
} from "react-native";
import * as Location from "expo-location";
import { useSelector } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { selectUserId } from "../../store/authSlice";
import PgLayout from "../components/PgLayout";
import PgActionButton from "../components/PgActionButton";
import PgLoader from "../components/PgLoader";
import FadeSlideIn from "../components/FadeSlideIn";
import {
  getUserAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
} from "../api/physicalGoldApi";
import { performanceMonitor } from "../../utils/performanceMonitor";
import { FLATLIST_OPTIMIZATIONS, keyExtractor } from "../../utils/flatListOptimizations";
import { logger } from '../../utils/logger';

const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
  "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand",
  "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab",
  "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"
];
const ADDRESS_TYPES = [
  { label: "Home", icon: "home-outline" },
  { label: "Work", icon: "briefcase-outline" },
  { label: "Other", icon: "location-outline" },
];

const C = {
  bg: pgTheme.colors.bg,
  surface: pgTheme.colors.bg,
  border: pgTheme.colors.border,
  gold: pgTheme.colors.primary,
  goldLight: pgTheme.colors.primaryLight,
  goldDim: pgTheme.colors.goldWash,
  goldDimBorder: pgTheme.colors.goldEdge,
  textPri: pgTheme.colors.text,
  textSec: pgTheme.colors.textMuted,
  textTer: pgTheme.colors.textDisabled,
  error: pgTheme.colors.danger,
  success: pgTheme.colors.success,
};

const SectionHeader = ({ title }) => (
  <View style={styles.sectionHeader}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
  </View>
);

const AddressCard = ({ address, onEdit, onDelete, deleting }) => (
  <View style={styles.addressCard}>
    <View style={styles.addressHeader}>
      <View style={styles.addressTypeBadge}>
        <Text style={styles.addressTypeText}>{address.type || "Home"}</Text>
      </View>
      <View style={styles.addressActions}>
        <TouchableOpacity accessibilityRole="button"
          accessibilityLabel="Edit address"
          onPress={() => onEdit(address)}
          style={styles.iconBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }}
        >
          <Text style={styles.editLink}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button"
          onPress={() => onDelete(address.id)}
          style={styles.iconBtn}
          disabled={deleting === address.id}
        >
          {deleting === address.id ? (
            <ActivityIndicator size="small" color={C.error} />
          ) : (
            <Ionicons name="trash" size={18} color={C.error} />
          )}
        </TouchableOpacity>
      </View>
    </View>
    <View style={styles.addressBody}>
      <Ionicons name="location-outline" size={16} color={C.gold} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.addressLine1}>
          {[address.flatNo, address.address].filter(Boolean).join(", ")}
        </Text>
        {address.landMark ? (
          <Text style={styles.addressLine2}>Near {address.landMark}</Text>
        ) : null}
        {(address.area || address.city) ? (
          <Text style={styles.addressLine2}>
            {[address.area, address.city].filter(Boolean).join(", ")}
          </Text>
        ) : null}
      </View>
    </View>
    <View style={styles.addressFooter}>
      <Text style={styles.addressMeta}>
        {address.state} - {address.pinCode}
      </Text>
    </View>
  </View>
);

const PgAddressScreen = ({ navigation, route }) => {
  const userId = useSelector(selectUserId);
  const returnTo = route?.params?.returnTo;
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const stackFields = width < 350 || fontScale > 1.25;

  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingAddressId, setDeletingAddressId] = useState(null);
  const [addressForm, setAddressForm] = useState({
    flatNo: "",
    landMark: "",
    address: "",
    state: "",
    city: "",
    area: "",
    pinCode: "",
    type: "Home",
    latitude: "",
    longitude: "",
  });
  const [errors, setErrors] = useState({});
  const [showStateDropdown, setShowStateDropdown] = useState(false);
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [fetchingLocation, setFetchingLocation] = useState(false);

  // Keyboard handling for the address sheet. The app is edge-to-edge on
  // Android, so adjustResize no longer shrinks the window (and a Modal is its
  // own window anyway) — the sheet has to lift itself above the keyboard.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const modalScrollRef = useRef(null);

  const scrollFocusedFieldIntoView = useCallback(() => {
    const scroll = modalScrollRef.current;
    const focused = TextInput.State.currentlyFocusedInput?.();
    const content = scroll?.getInnerViewRef?.();
    if (!scroll || !focused || !content) return;
    focused.measureLayout(
      content,
      (_x, y) => scroll.scrollTo({ y: Math.max(0, y - 72), animated: true }),
      () => {}
    );
  }, []);

  // Moving between fields while the keyboard is already up doesn't fire a
  // keyboard event, so scroll the newly focused field into view here.
  const keyboardOpenRef = useRef(false);
  keyboardOpenRef.current = keyboardOpen;
  const handleFieldFocus = useCallback(() => {
    if (keyboardOpenRef.current) setTimeout(scrollFocusedFieldIntoView, 50);
  }, [scrollFocusedFieldIntoView]);

  useEffect(() => {
    if (!showModal) return undefined;
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvt, () => {
      setKeyboardOpen(true);
      // Wait for the sheet to finish resizing before measuring.
      setTimeout(scrollFocusedFieldIntoView, Platform.OS === "ios" ? 300 : 120);
    });
    const hideSub = Keyboard.addListener(hideEvt, () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
      setKeyboardOpen(false);
    };
  }, [showModal, scrollFocusedFieldIntoView]);

  useEffect(() => {
    performanceMonitor.startMeasure('PgAddressScreen');
    fetchAddresses();
  }, []);

  const STORAGE_KEY = `addresses_${userId}`;

  const fetchAddresses = async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);

      const addressList = await getUserAddresses(userId);

      const transformedAddresses = addressList.map((addr) => ({
        id: addr.id,
        flatNo: addr.flatNo || "",
        landMark: addr.landMark || "",
        address: addr.address || "",
        state: addr.state || "",
        city: addr.city || "",
        area: addr.area || "",
        pinCode: addr.pincode || addr.pinCode || "",
        type: addr.type || "Home",
        latitude: addr.latitude || "",
        longitude: addr.longitude || "",
      }));

      setAddresses(transformedAddresses);
      performanceMonitor.endMeasure('PgAddressScreen');
    } catch (e) {
      Alert.alert("Error", "Failed to load addresses");
      setAddresses([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchPincodeDetails = async (pincode) => {
    if (!/^\d{6}$/.test(pincode)) return;

    setPincodeLoading(true);
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`);
      const data = await response.json();

      if (data[0]?.Status === "Success" && data[0]?.PostOffice?.length > 0) {
        const postOffice = data[0].PostOffice[0];
        const fetchedState = postOffice.State;
        const fetchedCity = postOffice.District;
        const fetchedArea = postOffice.Name;

        if (addressForm.state && addressForm.state !== fetchedState) {
          setErrors(prev => ({ ...prev, pinCode: `This pincode belongs to ${fetchedState}, not ${addressForm.state}` }));
          setPincodeLoading(false);
          return;
        }

        setAddressForm(prev => ({
          ...prev,
          state: fetchedState,
          city: fetchedCity,
          area: fetchedArea,
        }));
        setErrors(prev => ({ ...prev, pinCode: "" }));
        geocodeAddress({ ...addressForm, state: fetchedState, city: fetchedCity, area: fetchedArea, pinCode: pincode });
      } else {
        setErrors(prev => ({ ...prev, pinCode: "Invalid pincode" }));
      }
    } catch (error) {
      setErrors(prev => ({ ...prev, pinCode: "Failed to validate pincode" }));
    } finally {
      setPincodeLoading(false);
    }
  };

  // ── Geocoding — converts the typed address into lat/lng so delivery/routing
  // has real coordinates, without requiring the user to grant GPS permission.
  // Same Google Geocoding API + key already used by the web app for this. ──
  const GOOGLE_API_KEY = "AIzaSyAM29otTWBIAefQe6mb7f617BbnXTHtN0M";

  const geocodeAddress = async (fields) => {
    const { flatNo, landMark, address, pinCode, state } = fields;
    if (!flatNo?.trim() || !address?.trim() || !pinCode?.trim() || !state?.trim()) return;

    const query = [flatNo, landMark, address, pinCode, state].filter(Boolean).join(", ");
    setGeocoding(true);
    try {
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${GOOGLE_API_KEY}`
      );
      const data = await res.json();
      if (data.status === "OK" && data.results?.[0]?.geometry?.location) {
        const { lat, lng } = data.results[0].geometry.location;
        setAddressForm((prev) => ({ ...prev, latitude: String(lat), longitude: String(lng) }));
      }
    } catch (error) {
    } finally {
      setGeocoding(false);
    }
  };

  // ── Reverse geocoding — converts GPS coordinates back into address fields
  // (pinCode, state, city, area, address) so "Use my current location" fills
  // the form the same way the web app's does. ──
  const reverseGeocodeLocation = async (lat, lng) => {
    try {
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${GOOGLE_API_KEY}`
      );
      const data = await res.json();
      if (data.status !== "OK" || !data.results?.length) return null;

      const result = data.results[0];
      const component = (type) =>
        result.address_components.find((c) => c.types.includes(type))?.long_name || "";

      // Building up the "Complete Address" from every fine-grained component
      // (building → street → colony → neighborhood), skipping city/state/
      // pincode/country since those are captured separately below.
      const addressParts = [
        "subpremise", "premise", "route",
        "sublocality_level_2", "sublocality_level_1", "sublocality", "neighborhood",
      ]
        .map(component)
        .filter(Boolean);
      const uniqueAddressParts = [...new Set(addressParts)];

      return {
        pinCode: component("postal_code"),
        state: component("administrative_area_level_1"),
        city: component("locality") || component("administrative_area_level_2"),
        area: component("sublocality_level_1") || component("sublocality") || component("neighborhood"),
        address: uniqueAddressParts.join(", ") || result.formatted_address,
      };
    } catch (error) {
      return null;
    }
  };

  // ── Manual "use my current location" — matches web's fetchCurrentLocation ──
  const handleFetchCurrentLocation = async () => {
    setFetchingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Location Permission Needed",
          "Allow location access in your device settings to use this feature."
        );
        return;
      }

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Location request timed out")), 16000)
      );
      const position = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        timeoutPromise,
      ]);

      const { latitude, longitude } = position.coords;
      setAddressForm((prev) => ({
        ...prev,
        latitude: String(latitude),
        longitude: String(longitude),
      }));

      const reverseGeocoded = await reverseGeocodeLocation(latitude, longitude);
      if (reverseGeocoded) {
        setAddressForm((prev) => ({
          ...prev,
          pinCode: reverseGeocoded.pinCode || prev.pinCode,
          state: reverseGeocoded.state || prev.state,
          city: reverseGeocoded.city || prev.city,
          area: reverseGeocoded.area || prev.area,
          address: reverseGeocoded.address || prev.address,
        }));
      }
    } catch (error) {
      Alert.alert(
        "Couldn't Get Location",
        error?.message === "Location request timed out"
          ? "Location request timed out. Check your device location settings and try again."
          : "Your current location is unavailable. Check your device location settings."
      );
    } finally {
      setFetchingLocation(false);
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!addressForm.flatNo.trim())
      newErrors.flatNo = "Flat / house number is required";
    if (!addressForm.landMark.trim())
      newErrors.landMark = "Landmark is required";
    if (!addressForm.address.trim())
      newErrors.address = "Complete address is required";
    if (!addressForm.state.trim()) newErrors.state = "State is required";
    if (!addressForm.city.trim()) newErrors.city = "City is required";
    if (!addressForm.area.trim()) newErrors.area = "Area is required";
    if (!addressForm.pinCode.trim()) {
      newErrors.pinCode = "PIN code is required";
    } else if (!/^\d{6}$/.test(addressForm.pinCode)) {
      newErrors.pinCode = "PIN code must be exactly 6 digits";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSaveAddress = async () => {
    if (!validateForm()) return;

    setSaving(true);
    try {
      // Geocode as a last resort if the field-level triggers never got coordinates
      // (e.g. user typed everything before the pincode lookup finished).
      let { latitude, longitude } = addressForm;
      if (!latitude || !longitude) {
        try {
          const query = [addressForm.flatNo, addressForm.landMark, addressForm.address, addressForm.pinCode, addressForm.state]
            .filter(Boolean).join(", ");
          const res = await fetch(
            `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${GOOGLE_API_KEY}`
          );
          const data = await res.json();
          if (data.status === "OK" && data.results?.[0]?.geometry?.location) {
            latitude = String(data.results[0].geometry.location.lat);
            longitude = String(data.results[0].geometry.location.lng);
          }
        } catch (err) {
        }
      }

      const payload = {
        userId: Number(userId),
        flatNo: addressForm.flatNo,
        landMark: addressForm.landMark,
        address: addressForm.address,
        state: addressForm.state,
        city: addressForm.city,
        area: addressForm.area,
        // camelCase, matching the web app's payload to this same endpoint —
        // sending lowercase "pincode" here was the bug: the backend doesn't
        // recognize it, so the pincode silently failed to save on update.
        pinCode: addressForm.pinCode,
        type: addressForm.type,
        latitude: latitude || "",
        longitude: longitude || "",
      };

      if (editingAddress?.id) {
        payload.id = Number(editingAddress.id);
        await updateAddress(payload);
        Alert.alert("Success", "Address updated successfully");
      } else {
        await addAddress(payload);
        Alert.alert("Success", "Address added successfully");
      }

      setShowModal(false);
      setEditingAddress(null);
      setAddressForm({
        flatNo: "",
        landMark: "",
        address: "",
        state: "",
        city: "",
        area: "",
        pinCode: "",
        type: "Home",
        latitude: "",
        longitude: "",
      });
      setErrors({});
      await fetchAddresses();

      if (returnTo === "PgCheckout") {
        setTimeout(() => {
          navigation.navigate("PgCheckout");
        }, 500);
      }
    } catch (e) {
      logger.error("[SaveAddress] failed:", e);
      Alert.alert("Error", e?.message || "Failed to save address");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAddress = async (addressId) => {
    Alert.alert(
      "Delete Address",
      "Are you sure you want to delete this address?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeletingAddressId(addressId);
            try {
              await deleteAddress(userId, addressId);
              Alert.alert("Success", "Address deleted successfully");
              await fetchAddresses();
            } catch (error) {
              logger.error("[DeleteAddress Error]", error.message);
              Alert.alert(
                "Error",
                error?.message || "Failed to delete address",
              );
            } finally {
              setDeletingAddressId(null);
            }
          },
        },
      ],
    );
  };

  const handleEditAddress = (address) => {
    setEditingAddress(address);
    setAddressForm({
      flatNo: address.flatNo || "",
      landMark: address.landMark || "",
      address: address.address || "",
      state: address.state || "",
      city: address.city || "",
      area: address.area || "",
      pinCode: address.pinCode || "",
      type: address.type || "Home",
      latitude: address.latitude || "",
      longitude: address.longitude || "",
    });
    setErrors({});
    setShowModal(true);
  };

  const handleAddNewAddress = () => {
    setEditingAddress(null);
    setAddressForm({
      flatNo: "",
      landMark: "",
      address: "",
      state: "",
      city: "",
      area: "",
      pinCode: "",
      type: "Home",
      latitude: "",
      longitude: "",
    });
    setErrors({});
    setShowModal(true);
  };

  if (loading) {
    return (
      <PgLayout
        title="My Addresses"
        showBack
        onBack={() => navigation.goBack()}
      >
        <PgLoader label="Loading addresses..." />
      </PgLayout>
    );
  }

  return (
    <PgLayout title="My Addresses" showBack onBack={() => navigation.goBack()}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <FadeSlideIn>
          {addresses.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="location-outline" size={48} color={C.textTer} />
              <Text style={styles.emptyText}>No addresses yet</Text>
              <Text style={styles.emptySubtext}>
                Add your first address to get started
              </Text>
            </View>
          ) : (
            <>
              <SectionHeader title={`${addresses.length} SAVED ADDRESS${addresses.length > 1 ? "ES" : ""}`} />
              <FlatList
                data={addresses}
                keyExtractor={keyExtractor}
                scrollEnabled={false}
                contentContainerStyle={styles.addressesList}
                renderItem={({ item }) => (
                  <AddressCard
                    address={item}
                    onEdit={handleEditAddress}
                    onDelete={handleDeleteAddress}
                    deleting={deletingAddressId}
                  />
                )}
                {...FLATLIST_OPTIMIZATIONS.addressList}
              />
            </>
          )}
        </FadeSlideIn>
      </ScrollView>

      {/* Always visible, however many addresses are saved. */}
      <View style={styles.addBar}>
        <PgActionButton
          kind="primary" size="lg" icon="add-outline" label="Add New Address"
          onPress={handleAddNewAddress} fullWidth
        />
      </View>

      {/* Address Modal */}
      <Modal
        visible={showModal}
        animationType="fade"
        transparent
        onRequestClose={() => setShowModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior="padding"
        >
          <View style={styles.modalContent} accessibilityViewIsModal>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleIcon}>
                <Ionicons name={editingAddress ? "create-outline" : "location-outline"} size={20} color={C.gold} />
              </View>
              <Text accessibilityRole="header" style={styles.modalTitle}>
                {editingAddress ? "Update Address" : "Add New Address"}
              </Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close"
                onPress={() => setShowModal(false)}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color={C.textPri} />
              </TouchableOpacity>
            </View>

            <ScrollView
              ref={modalScrollRef}
              style={styles.modalScroll}
              contentContainerStyle={styles.modalFields}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
            >
              {/* Use current location — shown first so it can auto-fill the
                  fields below instead of being buried after them. */}
              <TouchableOpacity accessibilityRole="button"
                style={styles.gpsBtn}
                onPress={handleFetchCurrentLocation}
                disabled={fetchingLocation}
                accessibilityState={{ disabled: fetchingLocation, busy: fetchingLocation }}
                activeOpacity={0.75}
              >
                {fetchingLocation ? (
                  <ActivityIndicator size="small" color={C.textPri} />
                ) : (
                  <Ionicons name="navigate-outline" size={15} color={C.textPri} />
                )}
                <View style={styles.gpsCopy}>
                  <Text style={styles.gpsBtnText}>{fetchingLocation ? "Fetching location…" : "Use current location"}</Text>
                  <Text style={styles.gpsIntroText}>Auto-fill your address</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={C.gold} />
              </TouchableOpacity>

              <View style={styles.orDivider}>
                <View style={styles.orDividerLine} />
                <Text style={styles.orDividerText}>Enter address manually</Text>
                <View style={styles.orDividerLine} />
              </View>

              {/* 1–2. State + PIN Code, side by side */}
              <View style={[styles.fieldRow, stackFields && styles.fieldRowStacked]}>
                <View style={[styles.fieldContainer, !stackFields && styles.fieldHalf]}>
                  <Text style={styles.fieldLabel}>State *</Text>
                  <TouchableOpacity accessibilityRole="button"
                    accessibilityLabel={`State, required. ${addressForm.state || "Select state"}`}
                    style={[styles.dropdownBtn, errors.state && styles.fieldError]}
                    onPress={() => setShowStateDropdown(true)}
                  >
                    <Text style={[styles.dropdownBtnText, !addressForm.state && styles.dropdownPlaceholder]} numberOfLines={1}>
                      {addressForm.state || "Select"}
                    </Text>
                    <Ionicons name="chevron-down" size={18} color={C.textTer} />
                  </TouchableOpacity>
                  {errors.state && (
                    <Text style={styles.errorText}>{errors.state}</Text>
                  )}
                </View>

                <View style={[styles.fieldContainer, !stackFields && styles.fieldHalf]}>
                  <Text style={styles.fieldLabel}>PIN Code *</Text>
                  <View style={styles.pincodeRow}>
                    <TextInput
                      accessibilityLabel="PIN Code, required"
                      style={[styles.fieldInput, { flex: 1 }, errors.pinCode && styles.fieldError]}
                      placeholder="500001"
                      value={addressForm.pinCode}
                      onChangeText={(text) => {
                        setAddressForm({ ...addressForm, pinCode: text });
                        if (text.length === 6) {
                          fetchPincodeDetails(text);
                        }
                      }}
                      placeholderTextColor={C.textTer}
                    onFocus={handleFieldFocus}
                      maxLength={6}
                      keyboardType="numeric"
                    />
                    {pincodeLoading && (
                      <View pointerEvents="none" style={styles.pincodeSpinner}>
                        <ActivityIndicator size="small" color={C.gold} />
                      </View>
                    )}
                  </View>
                  {errors.pinCode && (
                    <Text style={styles.errorText}>{errors.pinCode}</Text>
                  )}
                </View>
              </View>
              {pincodeLoading && (
                <Text accessibilityLiveRegion="polite" style={styles.infoText}>Fetching city and area...</Text>
              )}

              {/* 3–4. City + Area, side by side (both auto-filled from pincode) */}
              <View style={[styles.fieldRow, stackFields && styles.fieldRowStacked]}>
                <View style={[styles.fieldContainer, !stackFields && styles.fieldHalf]}>
                  <Text style={styles.fieldLabel}>City *</Text>
                  <TextInput accessibilityLabel="City, required"
                    style={[styles.fieldInput, addressForm.city && styles.fieldInputAutoFilled, errors.city && styles.fieldError]}
                    placeholder="Auto-filled"
                    value={addressForm.city}
                    onChangeText={(text) =>
                      setAddressForm({ ...addressForm, city: text })
                    }
                    placeholderTextColor={C.textTer}
                    onFocus={handleFieldFocus}
                    editable={!!addressForm.city || addressForm.pinCode.length !== 6}
                  />
                  {errors.city && (
                    <Text style={styles.errorText}>{errors.city}</Text>
                  )}
                </View>

                <View style={[styles.fieldContainer, !stackFields && styles.fieldHalf]}>
                  <Text style={styles.fieldLabel}>Area *</Text>
                  <TextInput accessibilityLabel="Area, required"
                    style={[styles.fieldInput, addressForm.area && styles.fieldInputAutoFilled, errors.area && styles.fieldError]}
                    placeholder="Auto-filled"
                    value={addressForm.area}
                    onChangeText={(text) =>
                      setAddressForm({ ...addressForm, area: text })
                    }
                    placeholderTextColor={C.textTer}
                    onFocus={handleFieldFocus}
                    editable={!!addressForm.area || addressForm.pinCode.length !== 6}
                  />
                  {errors.area && (
                    <Text style={styles.errorText}>{errors.area}</Text>
                  )}
                </View>
              </View>

              {/* 5–6. Flat/House Number + Landmark, side by side */}
              <View style={[styles.fieldRow, stackFields && styles.fieldRowStacked]}>
                <View style={[styles.fieldContainer, !stackFields && styles.fieldHalf]}>
                  <Text style={styles.fieldLabel}>Flat / House No. *</Text>
                  <TextInput accessibilityLabel="Flat or house number, required"
                    style={[styles.fieldInput, errors.flatNo && styles.fieldError]}
                    placeholder="e.g., 4B"
                    value={addressForm.flatNo}
                    onChangeText={(text) =>
                      setAddressForm({ ...addressForm, flatNo: text })
                    }
                    onBlur={() => geocodeAddress(addressForm)}
                    placeholderTextColor={C.textTer}
                    onFocus={handleFieldFocus}
                  />
                  {errors.flatNo && (
                    <Text style={styles.errorText}>{errors.flatNo}</Text>
                  )}
                </View>

                <View style={[styles.fieldContainer, !stackFields && styles.fieldHalf]}>
                  <Text style={styles.fieldLabel}>Landmark *</Text>
                  <TextInput accessibilityLabel="Landmark, required"
                    style={[styles.fieldInput, errors.landMark && styles.fieldError]}
                    placeholder="e.g., Near City Mall"
                    value={addressForm.landMark}
                    onChangeText={(text) =>
                      setAddressForm({ ...addressForm, landMark: text })
                    }
                    onBlur={() => geocodeAddress(addressForm)}
                    placeholderTextColor={C.textTer}
                    onFocus={handleFieldFocus}
                  />
                  {errors.landMark && (
                    <Text style={styles.errorText}>{errors.landMark}</Text>
                  )}
                </View>
              </View>

              {/* 7. Building Name / Street */}
              <View style={styles.fieldContainer}>
                <Text style={styles.fieldLabel}>Building Name / Street *</Text>
                <TextInput accessibilityLabel="Building name or street, required"
                  style={[styles.fieldInput, errors.address && styles.fieldError]}
                  placeholder="e.g., Sunshine Apartments, MG Road"
                  value={addressForm.address}
                  onChangeText={(text) =>
                    setAddressForm({ ...addressForm, address: text })
                  }
                  onBlur={() => geocodeAddress(addressForm)}
                  placeholderTextColor={C.textTer}
                    onFocus={handleFieldFocus}
                />
                {errors.address && (
                  <Text style={styles.errorText}>{errors.address}</Text>
                )}
              </View>

              {/* 8. Address Type */}
              <View style={styles.fieldContainer}>
                <Text style={styles.fieldLabel}>Address Type</Text>
                <View style={styles.typeSelector}>
                  {ADDRESS_TYPES.map(({ label: type, icon }) => (
                    <TouchableOpacity accessibilityRole="button"
                      key={type}
                      style={[
                        styles.typeBtn,
                        addressForm.type === type && styles.typeBtnActive,
                      ]}
                      onPress={() => setAddressForm({ ...addressForm, type })}
                      accessibilityState={{ selected: addressForm.type === type }}
                    >
                      <Ionicons name={icon} size={15} color={addressForm.type === type ? C.textPri : C.textSec} />
                      <Text
                        style={[
                          styles.typeBtnText,
                          addressForm.type === type && styles.typeBtnTextActive,
                        ]}
                      >
                        {type}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Location status — coordinates are geocoded from the typed address */}
              <View accessibilityLiveRegion="polite" style={styles.locationStatusRow}>
                {geocoding ? (
                  <>
                    <ActivityIndicator size="small" color={C.gold} />
                    <Text style={styles.locationStatusText}>Locating address...</Text>
                  </>
                ) : addressForm.latitude && addressForm.longitude ? (
                  <>
                    <Ionicons name="checkmark-circle" size={14} color={C.success} />
                    <Text style={[styles.locationStatusText, { color: C.success }]}>
                      Location set: {Number(addressForm.latitude).toFixed(6)}, {Number(addressForm.longitude).toFixed(6)}
                    </Text>
                  </>
                ) : (
                  <>
                    <Ionicons name="location-outline" size={14} color={C.textTer} />
                    <Text style={styles.locationStatusText}>
                      Location will be set automatically from your address
                    </Text>
                  </>
                )}
              </View>

            </ScrollView>
            <View style={[styles.modalFooter, { paddingBottom: keyboardOpen ? pgTheme.space.sm : Math.max(insets.bottom, pgTheme.space.md) }]}>
              <PgActionButton
                kind="primary" size="lg" fullWidth icon="checkmark-outline"
                label={editingAddress ? "Update Address" : "Save Address"}
                onPress={handleSaveAddress}
                loading={saving}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* State Dropdown Modal */}
      <Modal
        visible={showStateDropdown}
        animationType="slide"
        transparent
        onRequestClose={() => setShowStateDropdown(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.dropdownModal, { paddingBottom: insets.bottom }]}>
            <View style={styles.modalHeader}>
              <Text accessibilityRole="header" style={styles.modalTitle}>Select State</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close"
                onPress={() => setShowStateDropdown(false)}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color={C.textPri} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={INDIAN_STATES}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity accessibilityRole="button"
                  style={styles.stateItem}
                  accessibilityState={{ selected: addressForm.state === item }}
                  onPress={() => {
                    setAddressForm({ ...addressForm, state: item });
                    setShowStateDropdown(false);
                  }}
                >
                  <Text style={styles.stateItemText}>{item}</Text>
                  {addressForm.state === item && (
                    <Ionicons name="checkmark" size={20} color={C.gold} />
                  )}
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </PgLayout>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: pgTheme.space.lg, paddingBottom: 100 },

  sectionHeader: { marginBottom: pgTheme.space.md },
  sectionTitle: pgTheme.textStyles.title,

  addBar: {
    paddingHorizontal: pgTheme.spacing.screen,
    paddingTop: pgTheme.space.sm,
    paddingBottom: pgTheme.space.md,
    backgroundColor: pgTheme.colors.cardBg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: pgTheme.colors.dividerLine,
  },

  addressesList: { gap: pgTheme.spacing.betweenCards },
  // Flat card: hairline outline, no shadow.
  addressCard: {
    backgroundColor: pgTheme.colors.cardBg,
    borderRadius: pgTheme.radius.card,
    padding: pgTheme.spacing.cardPadding,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.dividerLine,
  },
  addressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  addressTypeBadge: {
    backgroundColor: C.goldDim,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: pgTheme.radius.badge,
  },
  addressTypeText: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.textTitle },
  addressActions: { flexDirection: "row", gap: pgTheme.space.sm },
  iconBtn: { padding: 6, justifyContent: "center" },
  editLink: { fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.accentGoldInk }, // text link (no pencil icon)
  addressBody: { flexDirection: "row", gap: pgTheme.space.sm },
  addressLine1: {
    fontSize: pgTheme.font.body,
    fontWeight: pgTheme.weight.semibold,
    color: pgTheme.colors.textTitle,
    lineHeight: 19,
    marginBottom: 2,
  },
  addressLine2: { ...pgTheme.textStyles.body, lineHeight: 20 },
  addressFooter: {
    marginTop: pgTheme.space.sm,
    paddingTop: pgTheme.space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: pgTheme.colors.dividerLine,
  },
  addressMeta: pgTheme.textStyles.caption,

  emptyState: { alignItems: "center", paddingVertical: 48 },
  emptyText: {
    fontSize: pgTheme.type.title.fontSize,
    fontWeight: "600",
    color: C.textPri,
    marginTop: pgTheme.space.md,
  },
  emptySubtext: { fontSize: pgTheme.type.body.fontSize, color: C.textTer, marginTop: 6 },

  modalOverlay: {
    flex: 1,
    backgroundColor: pgTheme.colors.overlay,
    justifyContent: "flex-end",
    zIndex: 1000,
  },
  modalContent: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    backgroundColor: C.surface,
    borderTopLeftRadius: pgTheme.radius.sheet,
    borderTopRightRadius: pgTheme.radius.sheet,
    maxHeight: "94%",
    zIndex: 1001,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
    paddingHorizontal: pgTheme.space.lg,
    paddingVertical: pgTheme.space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  modalTitle: { ...pgTheme.textStyles.section, flex: 1 },
  modalTitleIcon: { width: 36, height: 36, borderRadius: pgTheme.radius.round, backgroundColor: C.goldDim, alignItems: "center", justifyContent: "center" },
  closeBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: pgTheme.colors.bgSubtle, alignItems: "center", justifyContent: "center" },
  modalScroll: { flexShrink: 1 },
  modalFields: { paddingHorizontal: pgTheme.space.lg, paddingVertical: pgTheme.space.md },
  modalFooter: { paddingHorizontal: pgTheme.space.lg, paddingTop: pgTheme.space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },

  fieldContainer: { marginBottom: pgTheme.space.md },
  fieldRow: { flexDirection: "row", gap: pgTheme.space.md },
  fieldRowStacked: { flexDirection: "column", gap: 0 },
  fieldHalf: { flex: 1, minWidth: 0 },
  fieldLabel: {
    fontSize: pgTheme.font.caption,
    fontWeight: pgTheme.weight.semibold,
    color: pgTheme.colors.textBody,
    marginBottom: pgTheme.space.xs,
  },
  // Flat input: one outline, no shadow, 46dp (same as Profile).
  fieldInput: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: pgTheme.radius.input,
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: pgTheme.space.sm,
    fontSize: pgTheme.font.body,
    color: pgTheme.colors.textTitle,
    minHeight: pgTheme.button.height.lg,
  },
  fieldError: { borderColor: C.error },

  errorText: { fontSize: pgTheme.font.caption, color: pgTheme.colors.negative, marginTop: pgTheme.space.xs },
  infoText: { fontSize: pgTheme.font.caption, color: pgTheme.colors.textBody, marginBottom: pgTheme.space.sm, fontWeight: pgTheme.weight.medium },

  typeSelector: { flexDirection: "row", gap: 10 },
  typeBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: pgTheme.button.height.md,
    flexDirection: "row",
    gap: pgTheme.space.xs,
    justifyContent: "center",
    flexWrap: "wrap",
    paddingVertical: pgTheme.space.sm,
    borderRadius: pgTheme.button.radius,
    backgroundColor: pgTheme.colors.bgSubtle, // flat, no outline
    alignItems: "center",
  },
  typeBtnActive: { backgroundColor: pgTheme.colors.accentTint },
  typeBtnText: { fontSize: pgTheme.font.body, fontWeight: pgTheme.weight.medium, color: pgTheme.colors.textBody },
  typeBtnTextActive: { color: pgTheme.colors.accentGoldInk, fontWeight: pgTheme.weight.semibold },

  locationStatusRow: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.xs },
  locationStatusText: { flex: 1, fontSize: pgTheme.font.caption, color: pgTheme.colors.textCaption, fontWeight: pgTheme.weight.medium },

  gpsIntroText: {
    fontSize: pgTheme.font.caption, color: pgTheme.colors.textBody, marginTop: 2,
  },
  gpsCopy: { flex: 1, minWidth: 0 },
  gpsBtn: {
    flexDirection: "row", alignItems: "center", gap: pgTheme.space.sm,
    backgroundColor: pgTheme.colors.accentTint, // flat champagne, no outline
    borderRadius: pgTheme.radius.card, padding: pgTheme.spacing.cardPadding,
  },
  gpsBtnText: { ...pgTheme.textStyles.headline, color: pgTheme.colors.accentGoldInk },

  orDivider: {
    flexDirection: "row", alignItems: "center", gap: 10,
    marginVertical: pgTheme.space.md,
  },
  orDividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: pgTheme.colors.dividerLine },
  orDividerText: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.textCaption, letterSpacing: 0.5 },

  dropdownBtn: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: pgTheme.radius.input,
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: pgTheme.space.sm,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: pgTheme.space.xs,
    minHeight: pgTheme.button.height.lg,
  },
  dropdownBtnText: { flexShrink: 1, fontSize: pgTheme.font.body, color: pgTheme.colors.textTitle, fontWeight: pgTheme.weight.medium },
  dropdownPlaceholder: { color: C.textTer },
  
  dropdownModal: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    backgroundColor: C.surface,
    borderTopLeftRadius: pgTheme.radius.sheet,
    borderTopRightRadius: pgTheme.radius.sheet,
    maxHeight: "70%",
  },
  stateItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: pgTheme.colors.dividerLine,
  },
  stateItemText: { fontSize: pgTheme.font.body, color: pgTheme.colors.textTitle, fontWeight: pgTheme.weight.medium },
  
  pincodeRow: { flexDirection: "row", alignItems: "center" },
  pincodeSpinner: { position: "absolute", right: pgTheme.space.sm, zIndex: 2 },
  fieldInputAutoFilled: {
    backgroundColor: C.goldDim,
    borderColor: C.goldDimBorder,
  },
});

export default PgAddressScreen;
