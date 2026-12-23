import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSelector } from "react-redux";
import { selectUserId } from "../../store/authSlice";
import {
  fetchMyPrizes,
  fetchMyEntries,
  fetchPrizeDetail,
  claimPrize,
  getUserAddresses,
} from "../api/physicalGoldApi";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import * as pgTheme from "../theme";

export default function PgRewardsScreen({ navigation }) {
  const userId = useSelector(selectUserId);
  const [tab, setTab] = useState("prizes"); // 'prizes' | 'entries'
  const [prizes, setPrizes] = useState([]);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [claimModalPrize, setClaimModalPrize] = useState(null);
  const [collectionType, setCollectionType] = useState("HOME_DELIVERY");
  const [nomineeName, setNomineeName] = useState("");
  const [nomineePhone, setNomineePhone] = useState("");
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [claiming, setClaiming] = useState(false);

  const loadData = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [prizesRes, entriesRes] = await Promise.all([
        fetchMyPrizes(0, 20).catch(() => ({ content: [] })),
        fetchMyEntries(0, 20).catch(() => ({ content: [] })),
      ]);
      setPrizes(Array.isArray(prizesRes?.content) ? prizesRes.content : []);
      setEntries(Array.isArray(entriesRes?.content) ? entriesRes.content : []);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openClaimModal = async (prize) => {
    const winnerId = prize.winnerId || prize.id;
    setClaimModalPrize(prize);
    setCollectionType("HOME_DELIVERY");
    setNomineeName("");
    setNomineePhone("");
    try {
      const [addrs] = await Promise.all([
        getUserAddresses(userId).catch(() => []),
        fetchPrizeDetail(winnerId).catch(() => null),
      ]);
      const list = Array.isArray(addrs) ? addrs : [];
      setAddresses(list);
      if (list.length > 0) setSelectedAddressId(list[0].id || list[0].addressId);
    } catch {}
  };

  const handleClaimPrize = async () => {
    if (!claimModalPrize) return;
    if (collectionType === "HOME_DELIVERY" && !selectedAddressId) {
      Alert.alert("Address Required", "Please add a delivery address first.", [
        { text: "Cancel", style: "cancel" },
        { text: "Add Address", onPress: () => navigation.navigate("PgAddress", { userId }) },
      ]);
      return;
    }
    if (collectionType === "NOMINEE_COLLECTION" && (!nomineeName.trim() || !nomineePhone.trim())) {
      Alert.alert("Nominee Required", "Please enter nominee name and phone number.");
      return;
    }
    const winnerId = claimModalPrize.winnerId || claimModalPrize.id;
    setClaiming(true);
    try {
      await claimPrize(winnerId, {
        prizeCollectionType: collectionType,
        idempotencyKey: `claim-${winnerId}-${Date.now()}`,
        ...(collectionType === "HOME_DELIVERY" ? { addressId: Number(selectedAddressId) } : {}),
        ...(collectionType === "NOMINEE_COLLECTION"
          ? { nomineeName: nomineeName.trim(), nomineePhone: nomineePhone.trim() }
          : {}),
      });
      setClaimModalPrize(null);
      Alert.alert("Prize Claimed!", "Your prize claim has been submitted.");
      loadData();
    } catch (err) {
      Alert.alert("Claim Failed", err?.message || "Unable to claim prize.");
    } finally {
      setClaiming(false);
    }
  };

  return (
    <PgLayout title="My Rewards & Entries" showBack onBack={() => navigation.goBack()}>
      <View style={styles.root}>
        <View style={styles.tabRow}>
          {[
            { key: "prizes", label: `My Prizes (${prizes.length})` },
            { key: "entries", label: `Lucky Entries (${entries.length})` },
          ].map((t) => {
            const active = tab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
                onPress={() => setTab(t.key)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <PgLoader label="Loading rewards..." fullscreen={false} />
        ) : tab === "prizes" ? (
          <FlatList
            data={prizes}
            keyExtractor={(item, i) => String(item.winnerId || item.id || i)}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="trophy-outline" size={38} color={pgTheme.colors.brandGold} />
                <Text style={styles.emptyTitle}>No Prizes Yet</Text>
                <Text style={styles.emptyDesc}>Participate in active campaigns to win gold & silver prizes.</Text>
                <TouchableOpacity style={styles.browseBtn} onPress={() => navigation.navigate("PgCampaigns")}>
                  <Text style={styles.browseBtnText}>Explore Campaigns</Text>
                </TouchableOpacity>
              </View>
            }
            renderItem={({ item }) => {
              const claimed = Boolean(item.claimed || item.claimStatus === "CLAIMED");
              return (
                <View style={styles.card}>
                  <View style={styles.cardTop}>
                    <Text style={styles.cardTitle}>{item.prizeTitle || item.prizeName || "Campaign Prize"}</Text>
                    <Text style={[styles.statusBadge, claimed && styles.statusClaimed]}>
                      {item.claimStatus || (claimed ? "CLAIMED" : "UNCLAIMED")}
                    </Text>
                  </View>
                  <Text style={styles.cardSub}>{item.campaignName || "OxyGold Campaign"}</Text>
                  {!claimed && (
                    <TouchableOpacity style={styles.claimBtn} onPress={() => openClaimModal(item)}>
                      <Text style={styles.claimBtnText}>Claim Prize</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            }}
          />
        ) : (
          <FlatList
            data={entries}
            keyExtractor={(item, i) => String(item.entryId || item.drawId || i)}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="ticket-outline" size={38} color={pgTheme.colors.brandGold} />
                <Text style={styles.emptyTitle}>No Entries Yet</Text>
                <Text style={styles.emptyDesc}>Buy eligible products during a campaign to earn lucky draw entries.</Text>
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{item.campaignName || "Campaign Entry"}</Text>
                <Text style={styles.cardSub}>
                  Draw #{item.drawId || "—"} · {item.entryStatus || item.status || "ACTIVE"}
                </Text>
              </View>
            )}
          />
        )}
      </View>

      <Modal visible={Boolean(claimModalPrize)} transparent animationType="slide" onRequestClose={() => setClaimModalPrize(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Claim Prize</Text>
              <TouchableOpacity onPress={() => setClaimModalPrize(null)}>
                <Ionicons name="close" size={22} color={pgTheme.colors.text} />
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {[
                { key: "HOME_DELIVERY", label: "Home Delivery" },
                { key: "SELF_PICKUP", label: "Self Pickup" },
                { key: "NOMINEE_COLLECTION", label: "Nominee" },
              ].map((opt) => {
                const active = collectionType === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.tabBtn, active && styles.tabBtnActive, { paddingVertical: 7 }]}
                    onPress={() => setCollectionType(opt.key)}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive, { fontSize: 11 }]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {collectionType === "HOME_DELIVERY" && (
              <>
                <Text style={styles.cardSub}>
                  Select a delivery address for {claimModalPrize?.prizeTitle || "your prize"}:
                </Text>
                {addresses.length === 0 ? (
                  <TouchableOpacity
                    style={styles.browseBtn}
                    onPress={() => {
                      setClaimModalPrize(null);
                      navigation.navigate("PgAddress", { userId });
                    }}
                  >
                    <Text style={styles.browseBtnText}>Add Delivery Address</Text>
                  </TouchableOpacity>
                ) : (
                  addresses.map((addr) => {
                    const aid = addr.id || addr.addressId;
                    const active = aid === selectedAddressId;
                    return (
                      <TouchableOpacity
                        key={String(aid)}
                        style={[styles.addrOption, active && styles.addrOptionActive]}
                        onPress={() => setSelectedAddressId(aid)}
                      >
                        <Ionicons
                          name={active ? "radio-button-on" : "radio-button-off"}
                          size={18}
                          color={pgTheme.colors.primary}
                        />
                        <Text style={styles.addrText} numberOfLines={2}>
                          {[addr.addressLine1, addr.city, addr.pincode].filter(Boolean).join(", ")}
                        </Text>
                      </TouchableOpacity>
                    );
                  })
                )}
              </>
            )}
            {collectionType === "NOMINEE_COLLECTION" && (
              <View style={{ gap: 8 }}>
                <TextInput
                  style={styles.input}
                  value={nomineeName}
                  onChangeText={setNomineeName}
                  placeholder="Nominee Full Name"
                  placeholderTextColor={pgTheme.colors.textDisabled}
                />
                <TextInput
                  style={styles.input}
                  value={nomineePhone}
                  onChangeText={setNomineePhone}
                  keyboardType="phone-pad"
                  placeholder="Nominee Phone Number"
                  placeholderTextColor={pgTheme.colors.textDisabled}
                />
              </View>
            )}
            {collectionType === "SELF_PICKUP" && (
              <Text style={styles.cardSub}>
                You can collect your prize directly from the designated OxyGold hub once confirmed.
              </Text>
            )}
            <TouchableOpacity
              style={[styles.claimBtn, claiming && { opacity: 0.65 }]}
              onPress={handleClaimPrize}
              disabled={claiming || (collectionType === "HOME_DELIVERY" && addresses.length === 0)}
            >
              {claiming ? (
                <ActivityIndicator size="small" color={pgTheme.colors.onPrimary} />
              ) : (
                <Text style={styles.claimBtnText}>Confirm & Claim</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </PgLayout>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: pgTheme.colors.background },
  tabRow: { flexDirection: "row", gap: 10, padding: pgTheme.space.lg },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    alignItems: "center",
    backgroundColor: pgTheme.colors.bg,
  },
  tabBtnActive: { backgroundColor: pgTheme.colors.primary, borderColor: pgTheme.colors.primary },
  tabText: { fontSize: 13, fontWeight: "700", color: pgTheme.colors.textMuted },
  tabTextActive: { color: pgTheme.colors.onPrimary },
  list: { paddingHorizontal: pgTheme.space.lg, paddingBottom: pgTheme.space.xxl, gap: 10 },
  card: {
    padding: 14,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    backgroundColor: pgTheme.colors.bg,
    gap: 6,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: "700", color: pgTheme.colors.text, flex: 1 },
  cardSub: { fontSize: 13, color: pgTheme.colors.textMuted },
  statusBadge: {
    fontSize: 11,
    fontWeight: "700",
    color: pgTheme.colors.warning,
    backgroundColor: pgTheme.colors.warningTint,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusClaimed: { color: pgTheme.colors.success, backgroundColor: pgTheme.colors.successTint },
  claimBtn: {
    marginTop: 4,
    backgroundColor: pgTheme.colors.primary,
    paddingVertical: 10,
    borderRadius: pgTheme.radius.sm,
    alignItems: "center",
  },
  claimBtnText: { fontSize: 13, fontWeight: "700", color: pgTheme.colors.onPrimary },
  emptyBox: { alignItems: "center", padding: 36, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: pgTheme.colors.text },
  emptyDesc: { fontSize: 13, color: pgTheme.colors.textMuted, textAlign: "center" },
  browseBtn: {
    marginTop: 6,
    backgroundColor: pgTheme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: pgTheme.radius.sm,
  },
  browseBtnText: { fontSize: 13, fontWeight: "700", color: pgTheme.colors.onPrimary },
  modalOverlay: { flex: 1, backgroundColor: pgTheme.colors.overlay, justifyContent: "flex-end" },
  modalCard: { backgroundColor: pgTheme.colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: pgTheme.space.lg, gap: 12 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 17, fontWeight: "700", color: pgTheme.colors.text },
  addrOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: pgTheme.radius.sm,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
  },
  addrOptionActive: { borderColor: pgTheme.colors.primary, backgroundColor: pgTheme.colors.primaryTint },
  addrText: { fontSize: 13, color: pgTheme.colors.text, flex: 1 },
  input: {
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    borderRadius: pgTheme.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: pgTheme.colors.text,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
});
