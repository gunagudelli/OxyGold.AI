import * as pgTheme from "../theme";
import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Image,
  Alert,
  RefreshControl,
} from "react-native";
import { useSelector } from "react-redux";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { selectUserId, selectUserEmail } from "../../store/authSlice";
import PgLayout from "../components/PgLayout";
import PgActionButton from "../components/PgActionButton";
import { premiumSurface } from "../components/premiumSurface";
import PgLoader from "../components/PgLoader";
import {
  writeQuery,
  getAllQueries,
  cancelQuery,
  uploadQueryScreenshot,
} from "../api/physicalGoldApi";
import { logger } from '../../utils/logger';

const C = {
  gold: pgTheme.colors.primary,
  goldTint: pgTheme.colors.goldWash,
  navy: pgTheme.colors.text,
  navyMid: pgTheme.colors.textMuted,
  navyLight: pgTheme.colors.textMuted,
  border: pgTheme.colors.border,
  danger: pgTheme.colors.danger,
  dangerTint: pgTheme.colors.dangerTint,
  warn: pgTheme.colors.brandGold,
  warnTint: pgTheme.colors.goldWash,
};

const STATUS_TABS = [
  { key: "PENDING", label: "Pending" },
  { key: "COMPLETED", label: "Completed" },
  { key: "CANCELLED", label: "Cancelled" },
];

const STATUS_STYLE = {
  PENDING: { bg: C.warnTint, color: C.warn, icon: "time-outline" },
  COMPLETED: { bg: C.goldTint, color: C.gold, icon: "checkmark-circle-outline" },
  CANCELLED: { bg: C.dangerTint, color: C.danger, icon: "close-circle-outline" },
};

const formatDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const TicketCard = ({ item, onCancel, cancelling }) => {
  const statusStyle = STATUS_STYLE[item.queryStatus] || STATUS_STYLE.PENDING;
  return (
    <View style={styles.ticketCard}>
      <View style={styles.ticketHead}>
        <Text style={styles.ticketId} numberOfLines={1}>
          #{item.randomTicketId || item.ticketId || item.id}
        </Text>
        <View style={[styles.statusPill, { backgroundColor: statusStyle.bg }]}>
          <Ionicons name={statusStyle.icon} size={12} color={statusStyle.color} />
          <Text style={[styles.statusPillText, { color: statusStyle.color }]}>
            {item.queryStatus}
          </Text>
        </View>
      </View>

      <Text style={styles.ticketQuery}>{item.query}</Text>

      {!!item.createdAt && <Text style={styles.ticketDate}>{formatDate(item.createdAt)}</Text>}

      {Array.isArray(item.userDocuments) && item.userDocuments.length > 0 && (
        <View style={styles.attachRow}>
          <Ionicons name="attach-outline" size={14} color={C.navyLight} />
          <Text style={styles.attachText} numberOfLines={1}>
            {item.userDocuments.map((d) => d.fileName).join(", ")}
          </Text>
        </View>
      )}

      {!!item.comments && (
        <View style={styles.replyBox}>
          <Text style={styles.replyLabel}>
            Response{item.resolvedBy ? ` · ${item.resolvedBy}` : ""}
          </Text>
          <Text style={styles.replyText}>{item.comments}</Text>
        </View>
      )}

      {item.queryStatus === "PENDING" && (
        <TouchableOpacity accessibilityRole="button"
          style={styles.cancelBtn}
          onPress={() => onCancel(item)}
          disabled={cancelling}
        >
          {cancelling ? (
            <ActivityIndicator size="small" color={C.danger} />
          ) : (
            <>
              <Ionicons name="close-outline" size={14} color={C.danger} />
              <Text style={styles.cancelBtnText}>Cancel Ticket</Text>
            </>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
};

const PgSupportScreen = ({ navigation }) => {
  const userId = useSelector(selectUserId);
  const userEmail = useSelector(selectUserEmail);

  const [activeStatus, setActiveStatus] = useState("PENDING");
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);

  const [showForm, setShowForm] = useState(false);
  const [queryText, setQueryText] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadTickets = useCallback(
    async (status, { silent } = {}) => {
      if (!userId) return;
      if (!silent) setLoading(true);
      try {
        const list = await getAllQueries({ userId, queryStatus: status });
        setTickets(Array.isArray(list) ? list : []);
      } catch (error) {
        logger.error("[PgSupport] getAllQueries failed:", error.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  useFocusEffect(
    useCallback(() => {
      loadTickets(activeStatus);
    }, [loadTickets, activeStatus])
  );

  const handleTabPress = (status) => {
    setActiveStatus(status);
    setLoading(true);
    loadTickets(status);
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadTickets(activeStatus, { silent: true });
  };

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", "Please allow photo library access to attach a screenshot.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
    });
    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      setAttachment({
        uri: asset.uri,
        name: asset.fileName || `screenshot_${Date.now()}.jpg`,
        type: asset.mimeType || "image/jpeg",
      });
    }
  };

  const handleSubmit = async () => {
    if (!queryText.trim()) {
      Alert.alert("Query required", "Please describe your issue before submitting.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await writeQuery({ userId, query: queryText.trim(), email: userEmail });

      if (attachment && res?.ticketId) {
        try {
          await uploadQueryScreenshot(userId, res.ticketId, attachment);
        } catch (uploadErr) {
          logger.error("[PgSupport] screenshot upload failed:", uploadErr.message);
        }
      }

      setQueryText("");
      setAttachment(null);
      setShowForm(false);
      Alert.alert(
        "Query Submitted",
        `Your ticket ${res?.randomTicketId ? `#${res.randomTicketId} ` : ""}has been created. Our team will get back to you soon.`
      );
      setActiveStatus("PENDING");
      loadTickets("PENDING");
    } catch (error) {
      Alert.alert("Submission failed", error.message || "Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = (item) => {
    Alert.alert("Cancel Ticket", "Are you sure you want to cancel this ticket?", [
      { text: "No", style: "cancel" },
      {
        text: "Yes, Cancel",
        style: "destructive",
        onPress: async () => {
          setCancellingId(item.id);
          try {
            await cancelQuery(item.id, userId);
            loadTickets(activeStatus, { silent: true });
          } catch (error) {
            Alert.alert("Failed", error.message || "Could not cancel ticket.");
          } finally {
            setCancellingId(null);
          }
        },
      },
    ]);
  };

  return (
    <PgLayout title="Contact Support" showBack onBack={() => navigation.goBack()} hideLogo hideCart>
      <ScrollView
        style={styles.page}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={C.gold} />}
      >
          <View style={styles.hero}>
            <View style={styles.heroTop}>
              <View style={styles.heroIcon}>
                <Ionicons name="headset-outline" size={22} color={pgTheme.colors.goldInk} />
              </View>
              <View style={styles.heroCopy}>
                <Text accessibilityRole="header" style={styles.mainTitle}>Help & Support</Text>
                <Text style={styles.subtitle}>Raise a ticket for any issue and track its status here.</Text>
              </View>
            </View>

            {!showForm && (
              <PgActionButton
                compact variant="outline" icon="add-outline" label="Raise a New Query"
                style={styles.newQueryBtn} faceStyle={styles.newQueryFace}
                onPress={() => setShowForm(true)}
              />
            )}
          </View>
          {showForm && (
            <View style={styles.formCard}>
              <Text style={styles.formLabel}>Describe your issue</Text>
              <TextInput accessibilityLabel="Tell us what went wrong"
                style={styles.formInput}
                value={queryText}
                onChangeText={setQueryText}
                placeholder="Tell us what went wrong..."
                placeholderTextColor={C.navyLight}
                multiline
                textAlignVertical="top"
              />

              <TouchableOpacity accessibilityRole="button" style={styles.attachBtn} onPress={handlePickImage}>
                <Ionicons name="image-outline" size={16} color={C.gold} />
                <Text style={styles.attachBtnText}>
                  {attachment ? "Change screenshot" : "Attach a screenshot (optional)"}
                </Text>
              </TouchableOpacity>

              {attachment && (
                <View style={styles.previewRow}>
                  <Image source={{ uri: attachment.uri }} style={styles.previewImg} />
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear" onPress={() => setAttachment(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name="close-circle" size={20} color={C.navyLight} />
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.formActions}>
                <TouchableOpacity accessibilityRole="button"
                  style={styles.formCancelBtn}
                  onPress={() => {
                    setShowForm(false);
                    setQueryText("");
                    setAttachment(null);
                  }}
                  disabled={submitting}
                >
                  <Text style={styles.formCancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" style={styles.formSubmitBtn} onPress={handleSubmit} disabled={submitting}>
                  {submitting ? (
                    <ActivityIndicator size="small" color={pgTheme.colors.buyNowInk} />
                  ) : (
                    <Text style={styles.formSubmitBtnText}>Submit</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.tabsRow}>
            {STATUS_TABS.map((tab) => (
              <TouchableOpacity accessibilityRole="button"
                key={tab.key}
                accessibilityState={{ selected: activeStatus === tab.key }}
                style={[styles.tab, activeStatus === tab.key && styles.tabActive]}
                onPress={() => handleTabPress(tab.key)}
              >
                <Text style={[styles.tabText, activeStatus === tab.key && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {loading ? (
            <PgLoader label="Loading support tickets…" fullscreen={false} />
          ) : tickets.length === 0 ? (
            <View style={styles.emptyBox}>
              <View style={styles.heroIcon}>
                <Ionicons name="file-tray-outline" size={22} color={pgTheme.colors.goldInk} />
              </View>
              <Text style={styles.emptyText}>No {activeStatus.toLowerCase()} tickets</Text>
            </View>
          ) : (
            tickets.map((item) => (
              <TicketCard
                key={String(item.id)}
                item={item}
                onCancel={handleCancel}
                cancelling={cancellingId === item.id}
              />
            ))
          )}

          <View style={styles.helpBox}>
            <Text style={styles.helpTitle}>Prefer to reach us directly?</Text>
            <Text style={styles.helpLine}><Text style={styles.helpLabel}>Email: </Text>support@oxygold.ai</Text>
            <Text style={styles.helpLine}><Text style={styles.helpLabel}>Phone: </Text>+91 81432 71103</Text>
          </View>
      </ScrollView>
    </PgLayout>
  );
};

const styles = StyleSheet.create({
  page: { backgroundColor: pgTheme.colors.bgSubtle },
  scroll: { padding: pgTheme.space.lg, paddingBottom: pgTheme.space.xxl, gap: pgTheme.space.md },
  hero: { ...premiumSurface, padding: pgTheme.space.lg, gap: pgTheme.space.lg },
  heroTop: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.md },
  heroIcon: {
    width: 48, height: 48, backgroundColor: pgTheme.colors.primaryTint,
    borderRadius: pgTheme.radius.lg, alignItems: "center", justifyContent: "center",
  },
  heroCopy: { flex: 1, gap: pgTheme.space.xs },
  mainTitle: { ...pgTheme.type.display, fontWeight: "700" },
  subtitle: { ...pgTheme.type.body, color: C.navyLight, lineHeight: 20 },

  newQueryBtn: { alignSelf: "flex-start" },
  newQueryFace: {
    backgroundColor: pgTheme.colors.offerBg, borderColor: pgTheme.colors.primaryBorder,
    borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: pgTheme.space.md,
  },

  formCard: {
    ...premiumSurface, padding: pgTheme.space.lg,
  },
  formLabel: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: C.navy, marginBottom: pgTheme.space.sm },
  formInput: {
    backgroundColor: pgTheme.colors.bgSubtle, borderWidth: 1, borderColor: C.border, borderRadius: pgTheme.radius.md, padding: pgTheme.space.md,
    fontSize: pgTheme.type.body.fontSize, color: C.navy, minHeight: 90, marginBottom: pgTheme.space.md,
  },
  attachBtn: {
    flexDirection: "row", alignItems: "center", gap: pgTheme.space.sm,
    backgroundColor: pgTheme.colors.primaryTint, minHeight: pgTheme.layout.touchTarget,
    borderRadius: pgTheme.radius.md, paddingHorizontal: pgTheme.space.md, marginBottom: pgTheme.space.sm,
  },
  attachBtnText: { fontSize: pgTheme.type.body.fontSize, color: C.gold, fontWeight: "600" },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: pgTheme.space.md },
  previewImg: { width: 56, height: 56, borderRadius: pgTheme.radius.sm, backgroundColor: C.divider },
  formActions: { flexDirection: "row", gap: 10, marginTop: pgTheme.space.xs },
  formCancelBtn: {
    flex: 1, alignItems: "center", justifyContent: "center", minHeight: pgTheme.layout.touchTarget, borderRadius: pgTheme.radius.md,
    borderWidth: 1, borderColor: C.border,
  },
  formCancelBtnText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: C.navyMid },
  formSubmitBtn: {
    flex: 1, alignItems: "center", justifyContent: "center", minHeight: pgTheme.layout.buttonHeight, borderRadius: pgTheme.radius.md,
    backgroundColor: pgTheme.colors.buyNowBg,
  },
  formSubmitBtnText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "700", color: pgTheme.colors.buyNowInk},

  tabsRow: {
    ...premiumSurface, flexDirection: "row", padding: pgTheme.space.xs, gap: pgTheme.space.xs,
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 44, borderRadius: pgTheme.radius.md, padding: pgTheme.space.xs },
  tabActive: { backgroundColor: pgTheme.colors.primaryTint },
  tabText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: C.navyLight },
  tabTextActive: { color: C.navy },

  emptyBox: { ...premiumSurface, alignItems: "center", justifyContent: "center", padding: pgTheme.space.xl, gap: pgTheme.space.md },
  emptyText: { fontSize: pgTheme.type.body.fontSize, color: C.navyLight, fontWeight: "500" },

  ticketCard: {
    ...premiumSurface, padding: pgTheme.space.lg,
  },
  ticketHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: pgTheme.space.sm, gap: pgTheme.space.sm },
  ticketId: { fontSize: pgTheme.type.body.fontSize, fontWeight: "700", color: C.navy, flex: 1 },
  statusPill: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.xs, paddingHorizontal: pgTheme.space.sm, paddingVertical: pgTheme.space.xs, borderRadius: 20 },
  statusPillText: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "700" },
  ticketQuery: { fontSize: pgTheme.type.body.fontSize, color: C.navyMid, lineHeight: 19, marginBottom: 6, fontWeight: "500" },
  ticketDate: { fontSize: pgTheme.type.caption.fontSize, color: C.navyLight, marginBottom: pgTheme.space.xs },
  attachRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  attachText: { fontSize: pgTheme.type.small.fontSize, color: C.navyLight, flex: 1 },
  replyBox: { marginTop: 10, padding: 10, backgroundColor: C.goldTint, borderRadius: pgTheme.radius.sm },
  replyLabel: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "700", color: C.gold, marginBottom: pgTheme.space.xs },
  replyText: { fontSize: pgTheme.type.body.fontSize, color: C.navyMid, lineHeight: 18 },
  cancelBtn: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", marginTop: 10 },
  cancelBtnText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: C.danger },

  helpBox: {
    ...premiumSurface, padding: pgTheme.space.lg,
  },
  helpTitle: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: C.navy, marginBottom: pgTheme.space.sm },
  helpLine: { fontSize: pgTheme.type.body.fontSize, color: C.navyMid, lineHeight: 21 },
  helpLabel: { fontWeight: "700", color: C.navy },
});

export default PgSupportScreen;
