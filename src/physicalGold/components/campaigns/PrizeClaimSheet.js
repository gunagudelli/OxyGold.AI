import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ProductImage from "../ProductImage";
import { fetchPrizeDetail, claimPrize, getUserAddresses, getUserProfile } from "../../api/physicalGoldApi";
import { resolveImageUrl } from "../../utils/resolveImageUrl";
import { PressableScale } from "./motion";
import { CARD, TEXT, UI, formatDateTime, formatLongDate, statusBadge, toneColors } from "./campaignUi";

const METHODS = [
  { key: "HOME_DELIVERY", label: "Home Delivery", icon: "car-outline", flag: "homeDeliveryEnabled" },
  { key: "NOMINEE_COLLECTION", label: "Nominee", icon: "people-outline", flag: "nomineeCollectionEnabled" },
  { key: "SELF_PICKUP", label: "Self-Pickup", icon: "storefront-outline", flag: "selfPickupEnabled" },
];

// Random v4-style id; used only as the claim's duplicate-protection key.
function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const h = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16));
  h[12] = "4";
  h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  const s = h.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

const money = (amount, currency) => {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "—";
  return `${currency && currency !== "INR" ? `${currency} ` : "₹"}${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
};
const label = (v) => String(v || "").replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const addressLine = (a) => [a.addressLine1, a.addressLine2, a.city, a.state, a.pincode].filter(Boolean).join(", ");

// Text field that scrolls itself into view above the keyboard when focused.
function Field({ onFocusField, ...props }) {
  const ref = useRef(null);
  return <TextInput ref={ref} {...props} onFocus={() => onFocusField?.(ref)} />;
}

// Claim a prize or view its delivery status — same rules and API calls as the website.
export default function PrizeClaimSheet({ prize, userId, onClose, onClaimed, onAddAddress }) {
  const winnerId = prize?.winnerId;
  const [detail, setDetail] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [quoting, setQuoting] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [method, setMethod] = useState("HOME_DELIVERY");
  const [addressId, setAddressId] = useState(null);
  const [pickupId, setPickupId] = useState(null);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [nomineeName, setNomineeName] = useState("");
  const [nomineePhone, setNomineePhone] = useState("");
  // Winner details & consent (same as the website): name, city and mobile are
  // required, email optional; filled from the profile and first saved address.
  const [winnerName, setWinnerName] = useState("");
  const [winnerCity, setWinnerCity] = useState("");
  const [winnerMobile, setWinnerMobile] = useState("");
  const [winnerEmail, setWinnerEmail] = useState("");
  const [consent, setConsent] = useState(false);
  // Compact view: prefilled name/mobile/email show as one line with "Edit".
  const [editWinner, setEditWinner] = useState(false);
  // Delivery address: one selected row; the full list opens like a dropdown.
  const [addrOpen, setAddrOpen] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  // One key per (prize, method): a retry after a timeout can never create a second claim.
  const idempotencyRef = useRef(null);

  // Keyboard: this sheet is its own window, which Android does not resize, so
  // lift it by however much the keyboard actually covers (0 when the system
  // already resized it), and scroll the focused field into view.
  const overlayRef = useRef(null);
  const scrollRef = useRef(null);
  const contentRef = useRef(null);
  const [kbLift, setKbLift] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "android") return undefined;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      const kbTop = e?.endCoordinates?.screenY;
      const node = overlayRef.current;
      if (!node || !Number.isFinite(kbTop)) return;
      node.measureInWindow((x, y, w, h) => setKbLift(Math.max(0, Math.round(y + h - kbTop))));
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setKbLift(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  // The Confirm button sits in a fixed footer: bring any error message into view.
  useEffect(() => { if (error) scrollRef.current?.scrollTo({ y: 0, animated: true }); }, [error]);
  const focusField = (ref) => {
    // After the sheet has lifted, bring the field to just below the top.
    setTimeout(() => {
      const field = ref?.current;
      const content = contentRef.current;
      if (!field || !content || !field.measureLayout) return;
      field.measureLayout(
        content,
        (x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 90), animated: true }),
        () => {},
      );
    }, 280);
  };

  useEffect(() => {
    if (winnerId == null) return undefined;
    let alive = true;
    setLoading(true);
    Promise.all([
      fetchPrizeDetail(winnerId).catch(() => null),
      userId ? getUserAddresses(userId).catch(() => []) : Promise.resolve([]),
      userId ? getUserProfile(userId).catch(() => null) : Promise.resolve(null),
    ]).then(([d, addrs, prof]) => {
      if (!alive) return;
      setDetail(d);
      const list = Array.isArray(addrs) ? addrs : Array.isArray(addrs?.data) ? addrs.data : [];
      setAddresses(list);
      if (list.length > 0) setAddressId(Number(list[0].id ?? list[0].addressId));
      // Prefill only empty fields (never overwrite what the customer typed).
      const p = prof?.body || prof?.data || prof || {};
      const fullName = p.fullName || [p.firstName || p.name, p.lastName].filter(Boolean).join(" ").trim();
      setWinnerName((v) => v || fullName || "");
      setWinnerMobile((v) => v || p.mobileNumber || p.phoneNumber || p.mobile || "");
      setWinnerEmail((v) => v || p.email || "");
      setWinnerCity((v) => v || (list[0]?.city ? String(list[0].city) : ""));
      const o = d?.collectionOptions;
      if (o?.homeDeliveryEnabled) setMethod("HOME_DELIVERY");
      else if (o?.nomineeCollectionEnabled) setMethod("NOMINEE_COLLECTION");
      else if (o?.selfPickupEnabled) setMethod("SELF_PICKUP");
      if (o?.pickupLocations?.length) setPickupId(o.pickupLocations[0].id);
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [winnerId, userId]);

  const delivery = detail?.prizeDelivery;
  const isClaimed = Boolean(delivery && (delivery.claimedAt || (delivery.prizeDeliveryStatus && delivery.prizeDeliveryStatus !== "CLAIM_PENDING")));
  const statusOnly = isClaimed || !prize?.claimAvailable;
  const needsAddress = method === "HOME_DELIVERY" || method === "NOMINEE_COLLECTION";

  // Read-only delivery quote whenever the address changes (serviceability + charge).
  useEffect(() => {
    if (loading || statusOnly || !addressId || !needsAddress) return undefined;
    let alive = true;
    setQuoting(true);
    fetchPrizeDetail(winnerId, addressId)
      .then((updated) => { if (alive && updated) setDetail(updated); })
      .catch(() => {})
      .finally(() => { if (alive) setQuoting(false); });
    return () => { alive = false; };
  }, [winnerId, addressId, method, loading, statusOnly, needsAddress]);

  const opts = detail?.collectionOptions;
  const quote = detail?.deliveryQuote;
  // All India campaigns: no PIN-code list, so matchedLocationId can be null —
  // the quote's `serviceable` flag alone decides availability (as on web).
  const coverage = opts?.deliveryCoverage ?? detail?.deliveryConfiguration?.deliveryCoverage ?? null;
  const allIndia = coverage === "ALL_INDIA";
  const methods = METHODS.filter((m) => opts?.[m.flag]);
  const pickupLocations = opts?.pickupLocations ?? [];
  const gifts = useMemo(
    () => (detail?.pickupGifts ?? []).filter((g) => !pickupId || g.pickupLocationId == null || g.pickupLocationId === pickupId),
    [detail, pickupId],
  );
  const methodEnabled = Boolean(methods.find((m) => m.key === method));
  const unserviceable = needsAddress && Boolean(quote && !quote.serviceable);
  const winnerDetailsOk = Boolean(winnerName.trim() && winnerCity.trim() && winnerMobile.trim());
  // Name and mobile were prefilled and the customer hasn't asked to edit: show them as one line.
  const compactWinner = !editWinner && Boolean(winnerName.trim() && winnerMobile.trim());
  const canSubmit = !claiming && !quoting && consent && winnerDetailsOk && prize?.claimAvailable && detail && methodEnabled && !unserviceable;

  const submit = async () => {
    setError("");
    if (!prize?.claimAvailable || !detail) return setError("Prize claim is not available.");
    if (!winnerDetailsOk) { setEditWinner(true); return setError("Please enter your name, city, and mobile number to claim the prize."); }
    if (!consent) return setError("Please agree to the winner display consent to claim your prize.");
    if (needsAddress && !addressId) return setError("Please select a delivery address.");
    if (unserviceable) return setError("Home delivery is not available for this address. Choose another address or switch to Self-Pickup.");
    if (method === "NOMINEE_COLLECTION" && (!nomineeName.trim() || !nomineePhone.trim())) return setError("Nominee name and phone number are required.");
    if (method === "SELF_PICKUP" && !pickupId) return setError("Please select a self-pickup centre.");

    const opKey = `${winnerId}:${method}`;
    if (!idempotencyRef.current || idempotencyRef.current.key !== opKey) {
      idempotencyRef.current = { key: opKey, token: newIdempotencyKey() };
    }
    setClaiming(true);
    try {
      const res = await claimPrize(winnerId, {
        prizeCollectionType: method,
        idempotencyKey: idempotencyRef.current.token,
        addressId: needsAddress ? addressId : null,
        pickupLocationId: method === "SELF_PICKUP" ? pickupId : null,
        // Blank recipient fields fall back to the winner's own name / mobile (as on the website).
        recipientName: method === "HOME_DELIVERY" ? recipientName.trim() || winnerName.trim() || undefined : undefined,
        recipientPhone: method === "HOME_DELIVERY" ? recipientPhone.trim() || winnerMobile.trim() || undefined : undefined,
        nomineeName: method === "NOMINEE_COLLECTION" ? nomineeName.trim() : undefined,
        nomineePhone: method === "NOMINEE_COLLECTION" ? nomineePhone.trim() : undefined,
      });
      idempotencyRef.current = null;
      setDone({ code: res?.prizeDeliveryCode || null });
      onClaimed?.();
    } catch (err) {
      const msg = err?.message || "Unable to submit prize claim.";
      setError(msg.includes("LOCATION_NOT_SERVICEABLE")
        ? "Home delivery is not available for this address. Choose another address or switch to Self-Pickup."
        : msg);
    } finally {
      setClaiming(false);
    }
  };

  const renderStatus = () => {
    if (!delivery) {
      return (
        <View style={styles.notice}>
          <Ionicons name="information-circle-outline" size={16} color={UI.gold} />
          <Text style={styles.noticeText}>
            {prize?.nextAction || "This prize can't be claimed right now. Delivery details will appear here once available."}
          </Text>
        </View>
      );
    }
    const badge = statusBadge(delivery.prizeDeliveryStatus);
    const tc = toneColors(badge.tone);
    const rows = [
      ["Collection method", label(delivery.prizeCollectionType || "PENDING")],
      ["Expected delivery", delivery.expectedDeliveryDate ? formatLongDate(delivery.expectedDeliveryDate) : "—"],
      delivery.claimedAt ? ["Claimed on", formatDateTime(delivery.claimedAt)] : null,
      delivery.deliveryCharge != null && delivery.deliveryCharge > 0
        ? ["Delivery charge", `${money(delivery.deliveryCharge, delivery.currency)} · ${label(delivery.deliveryPaymentStatus)}`]
        : null,
    ].filter(Boolean);
    return (
      <View style={{ gap: 12 }}>
        <View style={styles.codeCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.codeLabel}>Delivery code</Text>
            <Text style={styles.code}>{delivery.prizeDeliveryCode || "—"}</Text>
          </View>
          <View style={[styles.pill, { backgroundColor: tc.bg }]}>
            <Text style={[styles.pillText, { color: tc.fg }]}>{badge.label}</Text>
          </View>
        </View>
        <View style={styles.rows}>
          {rows.map(([k, v], i) => (
            <View key={k} style={[styles.row, i > 0 && styles.rowBorder]}>
              <Text style={styles.rowKey}>{k}</Text>
              <Text style={styles.rowVal}>{v}</Text>
            </View>
          ))}
        </View>
        {delivery.trackingNumber ? (
          <View style={styles.notice}>
            <Ionicons name="navigate-outline" size={16} color={UI.gold} />
            <Text style={styles.noticeText}>Tracking: {delivery.trackingNumber}</Text>
            {delivery.trackingUrl ? (
              <TouchableOpacity onPress={() => Linking.openURL(delivery.trackingUrl).catch(() => {})} hitSlop={8}>
                <Text style={styles.link}>Track</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  const renderClaimForm = () => (
    <View style={{ gap: 14 }}>
      {error ? (
        <View style={[styles.notice, styles.noticeError]}>
          <Ionicons name="alert-circle" size={16} color={UI.danger} />
          <Text style={[styles.noticeText, { color: UI.danger }]}>{error}</Text>
        </View>
      ) : null}

      {prize?.claimDeadline ? (
        <View style={styles.notice}>
          <Ionicons name="time-outline" size={16} color={UI.gold} />
          <Text style={styles.noticeText}>Claim before {formatDateTime(prize.claimDeadline)}</Text>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Text style={styles.fieldLabel}>How would you like to receive it?</Text>
        {methods.length === 0 ? (
          <Text style={styles.muted}>No collection method is available for this prize right now.</Text>
        ) : (
          <View style={styles.methods}>
            {methods.map((m) => {
              const active = method === m.key;
              return (
                <PressableScale
                  key={m.key}
                  containerStyle={{ flex: 1 }}
                  style={[styles.method, active && styles.methodActive]}
                  onPress={() => { setMethod(m.key); setError(""); }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <Ionicons name={m.icon} size={18} color={active ? UI.brown : UI.muted} />
                  <Text style={[styles.methodText, active && styles.methodTextActive]}>{m.label}</Text>
                </PressableScale>
              );
            })}
          </View>
        )}
      </View>

      {needsAddress && methodEnabled && (
        <View style={{ gap: 8 }}>
          <Text style={styles.fieldLabel}>Delivery address</Text>
          {allIndia ? (
            <View style={styles.quoteRow}>
              <Ionicons name="globe-outline" size={14} color={UI.live} />
              <Text style={styles.muted}>Delivery available across India</Text>
            </View>
          ) : null}
          {addresses.length === 0 ? (
            <TouchableOpacity style={styles.addAddress} onPress={onAddAddress} activeOpacity={0.8}>
              <Ionicons name="add-circle-outline" size={18} color={UI.brown} />
              <Text style={styles.addAddressText}>Add a delivery address</Text>
            </TouchableOpacity>
          ) : (() => {
            const selected = addresses.find((a) => Number(a.id ?? a.addressId) === addressId) || addresses[0];
            const many = addresses.length > 1;
            return (
              <View style={styles.dropdown}>
                <TouchableOpacity
                  style={styles.dropdownHead}
                  onPress={() => many && setAddrOpen((v) => !v)}
                  activeOpacity={many ? 0.7 : 1}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: addrOpen }}
                  accessibilityLabel="Delivery address"
                >
                  <Ionicons name="location-outline" size={18} color={UI.gold} />
                  <Text style={styles.optionText} numberOfLines={2}>{addressLine(selected)}</Text>
                  {many ? (
                    <View style={styles.dropdownAction}>
                      <Text style={styles.editLink}>{addrOpen ? "Close" : "Change"}</Text>
                      <Ionicons name={addrOpen ? "chevron-up" : "chevron-down"} size={16} color={UI.brown} />
                    </View>
                  ) : null}
                </TouchableOpacity>
                {many && addrOpen ? addresses.map((a) => {
                  const aid = Number(a.id ?? a.addressId);
                  const active = aid === addressId;
                  return (
                    <TouchableOpacity
                      key={String(aid)}
                      style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                      onPress={() => { setAddressId(aid); setAddrOpen(false); }}
                      activeOpacity={0.8}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                    >
                      <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={18} color={active ? UI.brown : UI.muted} />
                      <Text style={styles.optionText} numberOfLines={2}>{addressLine(a)}</Text>
                    </TouchableOpacity>
                  );
                }) : null}
              </View>
            );
          })()}
          {quoting ? (
            <View style={styles.quoteRow}>
              <ActivityIndicator size="small" color={UI.gold} />
              <Text style={styles.muted}>Checking delivery availability & charges…</Text>
            </View>
          ) : quote ? (
            <View style={[styles.notice, quote.serviceable ? styles.noticeOk : styles.noticeError]}>
              <Ionicons name={quote.serviceable ? "checkmark-circle" : "close-circle"} size={16} color={quote.serviceable ? UI.live : UI.danger} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.noticeText, { color: quote.serviceable ? UI.live : UI.danger }]}>
                  {quote.serviceable
                    ? quote.deliveryCharge != null && quote.deliveryCharge > 0
                      ? `Delivers here · Delivery charge ${money(quote.deliveryCharge, quote.currency)}`
                      : "Delivers here · No delivery fee quoted"
                    : "Delivery is not available for this address."}
                </Text>
                {(quote.blockingReasons || []).filter((r) => !String(r).includes("LOCATION_NOT_SERVICEABLE")).map((r) => (
                  <Text key={r} style={styles.muted}>• {r}</Text>
                ))}
                {!quote.serviceable && opts?.selfPickupEnabled ? (
                  <TouchableOpacity onPress={() => { setMethod("SELF_PICKUP"); setError(""); }} hitSlop={6}>
                    <Text style={styles.link}>Switch to Self-Pickup</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          ) : null}
          {method === "HOME_DELIVERY" && (
            <View style={styles.inputs}>
              <Field onFocusField={focusField} style={styles.input} value={recipientName} onChangeText={setRecipientName} placeholder="Recipient name (optional)" placeholderTextColor={UI.muted} />
              <Field onFocusField={focusField} style={styles.input} value={recipientPhone} onChangeText={setRecipientPhone} keyboardType="phone-pad" placeholder="Recipient phone (optional)" placeholderTextColor={UI.muted} />
            </View>
          )}
          {method === "NOMINEE_COLLECTION" && (
            <View style={styles.inputs}>
              <Field onFocusField={focusField} style={styles.input} value={nomineeName} onChangeText={setNomineeName} placeholder="Nominee full name *" placeholderTextColor={UI.muted} />
              <Field onFocusField={focusField} style={styles.input} value={nomineePhone} onChangeText={setNomineePhone} keyboardType="phone-pad" placeholder="Nominee phone *" placeholderTextColor={UI.muted} />
            </View>
          )}
        </View>
      )}

      {method === "SELF_PICKUP" && methodEnabled && (
        <View style={{ gap: 8 }}>
          <Text style={styles.fieldLabel}>Pickup centre</Text>
          {pickupLocations.map((loc) => {
            const active = loc.id === pickupId;
            return (
              <TouchableOpacity key={String(loc.id)} style={[styles.option, active && styles.optionActive]} onPress={() => setPickupId(loc.id)} activeOpacity={0.8}>
                <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={18} color={active ? UI.brown : UI.muted} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.optionTitle}>{loc.locationName}</Text>
                  <Text style={styles.optionText}>{[active ? loc.addressLine : null, loc.city, loc.state, loc.postalCode].filter(Boolean).join(", ")}</Text>
                  {active && loc.operatingHours ? <Text style={styles.muted}>Hours: {loc.operatingHours}</Text> : null}
                  {active && loc.contactNumber ? (
                    <Text style={styles.link} onPress={() => Linking.openURL(`tel:${loc.contactNumber}`).catch(() => {})}>Call {loc.contactNumber}</Text>
                  ) : null}
                  {active && loc.pickupInstructions ? <Text style={styles.muted}>{loc.pickupInstructions}</Text> : null}
                </View>
              </TouchableOpacity>
            );
          })}
          {gifts.length > 0 && (
            <View style={{ gap: 8 }}>
              <Text style={styles.fieldLabel}>Complimentary gift on pickup</Text>
              {gifts.map((g) => {
                const raw = g.images?.front || g.productImages?.[0]?.url || "";
                return (
                  <View key={String(g.pickupGiftId ?? g.giftId)} style={styles.gift}>
                    <View style={styles.giftImg}>
                      <ProductImage uri={raw ? resolveImageUrl(raw) : null} style={{ width: 34, height: 34 }} />
                    </View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text style={styles.optionTitle} numberOfLines={1}>{g.giftName || g.productName || `Gift #${g.giftId}`}</Text>
                      <Text style={[styles.muted, !g.available && { color: UI.upcoming }]} numberOfLines={1}>
                        FREE · Qty {g.quantityPerWinner} · {g.availabilityMessage || (g.available ? "Guaranteed on self-pickup" : "Currently unavailable")}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      <View style={{ gap: 8 }}>
        <Text style={styles.fieldLabel}>Winner details & consent</Text>
        {compactWinner ? (
          <View style={styles.summary}>
            <Ionicons name="person-circle-outline" size={20} color={UI.gold} />
            <View style={{ flex: 1 }}>
              <Text style={styles.optionTitle} numberOfLines={1}>{winnerName}</Text>
              <Text style={styles.muted} numberOfLines={1}>{[winnerMobile, winnerEmail].filter((v) => String(v).trim()).join(" · ")}</Text>
            </View>
            <TouchableOpacity onPress={() => setEditWinner(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Edit winner details">
              <Text style={styles.editLink}>Edit</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        <View style={styles.inputs}>
          {compactWinner ? null : <Field onFocusField={focusField} style={styles.input} value={winnerName} onChangeText={setWinnerName} placeholder="Full name *" placeholderTextColor={UI.muted} autoComplete="name" textContentType="name" />}
          <Field onFocusField={focusField} style={styles.input} value={winnerCity} onChangeText={setWinnerCity} placeholder="City *" placeholderTextColor={UI.muted} textContentType="addressCity" />
          {compactWinner ? null : <Field onFocusField={focusField} style={styles.input} value={winnerMobile} onChangeText={setWinnerMobile} keyboardType="phone-pad" placeholder="Mobile number *" placeholderTextColor={UI.muted} autoComplete="tel" textContentType="telephoneNumber" />}
          {compactWinner ? null : <Field onFocusField={focusField} style={styles.input} value={winnerEmail} onChangeText={setWinnerEmail} keyboardType="email-address" autoCapitalize="none" placeholder="Email (optional)" placeholderTextColor={UI.muted} autoComplete="email" textContentType="emailAddress" />}
        </View>
        <TouchableOpacity style={styles.consent} onPress={() => setConsent((v) => !v)} activeOpacity={0.8} accessibilityRole="checkbox" accessibilityState={{ checked: consent }}>
          <Ionicons name={consent ? "checkbox" : "square-outline"} size={20} color={consent ? UI.brown : UI.muted} />
          <Text style={styles.consentText}>
            I agree to show my name and city on the winners list. Mobile and email are used only to deliver my prize.
          </Text>
        </TouchableOpacity>
      </View>

    </View>
  );

  return (
    <Modal visible={Boolean(prize)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.overlay, kbLift > 0 && { paddingBottom: kbLift }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Full-size, invisible: where this window's bottom edge is (for the keyboard lift). */}
        <View ref={overlayRef} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} activeOpacity={1} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={TEXT.eyebrow}>Rank #{prize?.winningRank}</Text>
              <Text style={styles.title}>{done ? "Claim submitted" : statusOnly ? "Prize delivery status" : "Claim your prize"}</Text>
              <Text style={styles.sub} numberOfLines={2}>
                {prize?.rewardProductName}{prize?.rewardWeightGrams != null ? ` · ${prize.rewardWeightGrams}g × ${prize.rewardQuantity ?? 1}` : ""}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={10} style={styles.close} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={UI.ink} />
            </TouchableOpacity>
          </View>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            <View ref={contentRef} collapsable={false}>
            {loading ? (
              <View style={styles.loading}>
                <ActivityIndicator size="small" color={UI.gold} />
                <Text style={styles.muted}>Loading prize details…</Text>
              </View>
            ) : done ? (
              <View style={styles.success}>
                <View style={styles.successIcon}>
                  <Ionicons name="checkmark" size={30} color="#FFFFFF" />
                </View>
                <Text style={styles.title}>Your claim is in!</Text>
                <Text style={[styles.sub, { textAlign: "center" }]}>
                  We'll keep you posted on your prize.{done.code ? `\nReference: ${done.code}` : ""}
                </Text>
                <PressableScale containerStyle={{ alignSelf: "stretch" }} style={styles.submit} onPress={onClose}>
                  <Text style={styles.submitText}>Done</Text>
                </PressableScale>
              </View>
            ) : statusOnly ? renderStatus() : renderClaimForm()}
            </View>
          </ScrollView>
          {!loading && !done && !statusOnly ? (
            <View style={styles.footer}>
            <PressableScale style={[styles.submit, !canSubmit && styles.submitDisabled]} disabled={!canSubmit} onPress={submit} accessibilityRole="button">
              {claiming ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
                <Text style={[styles.submitText, !canSubmit && styles.submitTextDisabled]}>Confirm Prize Claim</Text>
              )}
            </PressableScale>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(28,20,14,0.55)" },
  sheet: { maxHeight: "90%", backgroundColor: "#FFFFFF", borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: UI.line, marginTop: 8 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: UI.line },
  title: TEXT.title,
  sub: { fontSize: 12, color: UI.body, lineHeight: 17 },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: UI.soft, alignItems: "center", justifyContent: "center" },
  body: { padding: 18, paddingBottom: 18 },
  loading: { alignItems: "center", gap: 8, paddingVertical: 30 },
  fieldLabel: { fontSize: 13, fontWeight: "600", color: UI.ink },
  muted: { fontSize: 12, color: UI.muted, lineHeight: 17 },
  link: { fontSize: 12, fontWeight: "600", color: UI.brown, textDecorationLine: "underline" },
  methods: { flexDirection: "row", gap: 8 },
  method: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 40, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line, backgroundColor: "#FFFFFF" },
  methodActive: { borderColor: "#C9A04A", backgroundColor: UI.goldSoft },
  methodText: { fontSize: 12, fontWeight: "600", color: UI.body },
  methodTextActive: { color: UI.brown },
  option: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line },
  optionActive: { borderColor: "#C9A04A", backgroundColor: UI.cream },
  optionTitle: { fontSize: 13, fontWeight: "600", color: UI.ink },
  optionText: { flex: 1, fontSize: 12, color: UI.body, lineHeight: 17 },
  addAddress: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, padding: 12, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: "#C9A04A" },
  addAddressText: { fontSize: 13, fontWeight: "600", color: UI.brown },
  quoteRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12, borderRadius: 12, backgroundColor: UI.goldSoft },
  noticeOk: { backgroundColor: UI.liveSoft },
  noticeError: { backgroundColor: "#FDECEA" },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 17, color: UI.body },
  inputs: { gap: 8 },
  input: { height: 44, borderWidth: StyleSheet.hairlineWidth, borderColor: "#D9D3C7", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 0, fontSize: 14, color: UI.ink, backgroundColor: "#FFFFFF" },
  summary: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line },
  dropdown: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line, overflow: "hidden" },
  dropdownHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  dropdownAction: { flexDirection: "row", alignItems: "center", gap: 2 },
  dropdownItem: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: UI.line },
  dropdownItemActive: { backgroundColor: UI.cream },
  editLink: { fontSize: 13, fontWeight: "600", color: UI.brown },
  footer: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: UI.line, backgroundColor: "#FFFFFF" },
  gift: { flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line },
  giftImg: { width: 40, height: 40, borderRadius: 8, backgroundColor: UI.goldSoft, alignItems: "center", justifyContent: "center" },
  consent: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 4 },
  consentText: { flex: 1, fontSize: 12, lineHeight: 17, color: UI.body },
  submit: { height: 46,
    borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: UI.green },
  submitDisabled: { backgroundColor: UI.soft },
  submitText: { fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
  submitTextDisabled: { color: UI.muted },
  codeCard: { ...CARD, flexDirection: "row", alignItems: "center", gap: 10, padding: 14, backgroundColor: UI.cream, borderColor: UI.creamLine },
  codeLabel: { fontSize: 11, color: UI.muted },
  code: { fontSize: 18, fontWeight: "700", letterSpacing: 1, color: UI.brown },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: "600" },
  rows: { ...CARD, paddingHorizontal: 14 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 11 },
  rowBorder: { borderTopWidth: 1, borderTopColor: UI.line },
  rowKey: { fontSize: 12, color: UI.muted },
  rowVal: { flexShrink: 1, fontSize: 12, fontWeight: "600", color: UI.ink, textAlign: "right" },
  success: { alignItems: "center", gap: 10, paddingVertical: 10 },
  successIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: UI.live, alignItems: "center", justifyContent: "center", marginBottom: 4 },
});
