import React, { useState } from "react";
import { ActivityIndicator, Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as pgTheme from "../theme";
import { getOrderDeliveryTracking } from "../api/physicalGoldApi";
import { OrderAction } from "./OrderPresentation";

const C = { gold: pgTheme.colors.primary, textTer: pgTheme.colors.textSecondary };

const TrackingTimeline = ({ tracking, loading, failed, onRetry }) => {
  if (loading) {
    return (
      <View style={styles.trackingLoading}>
        <ActivityIndicator size="small" color={C.gold} />
        <Text style={styles.trackingLoadingText}>Fetching tracking info...</Text>
      </View>
    );
  }

  if (failed) {
    return (
      <View style={styles.trackingError}>
        <Text style={styles.trackingEmptyText}>Tracking could not be loaded.</Text>
        <OrderAction label="Retry tracking" icon="refresh-outline" onPress={onRetry} />
      </View>
    );
  }

  if (!tracking) {
    return (
      <View style={styles.trackingEmpty}>
        <Ionicons name="cube-outline" size={18} color={C.textTer} />
        <Text style={styles.trackingEmptyText}>Tracking isn't available for this order yet</Text>
      </View>
    );
  }

  const { trackingNumber, statusLabel, deliveryBoy, deliveryAddress, timeline } = tracking;
  const partnerName = deliveryBoy
    ? [deliveryBoy.firstName, deliveryBoy.lastName].filter(Boolean).join(" ")
    : "";
  const partnerPhone =
    deliveryBoy?.phoneNumber || deliveryBoy?.mobileNumber || deliveryBoy?.phone || null;
  const events = Array.isArray(timeline) ? timeline : [];

  const InfoRow = ({ icon, label, value, right }) => (
    <View style={styles.tkRow}>
      <View style={styles.tkRowIcon}>
        <Ionicons name={icon} size={15} color={pgTheme.colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.tkRowLabel}>{label}</Text>
        <Text style={styles.tkRowValue}>
          {value}
        </Text>
      </View>
      {right}
    </View>
  );

  return (
    <View style={styles.trackingPanel}>
      {/* Current status banner */}
      {statusLabel ? (
        <View style={styles.tkStatus}>
          <Ionicons name="bicycle-outline" size={18} color={pgTheme.colors.goldInk} />
          <Text style={styles.tkStatusText}>{statusLabel}</Text>
        </View>
      ) : null}

      {/* Details */}
      {(trackingNumber || partnerName || deliveryAddress) && (
        <View style={styles.tkInfo}>
          {trackingNumber ? (
            <InfoRow icon="barcode-outline" label="Tracking No." value={trackingNumber} />
          ) : null}
          {partnerName ? (
            <InfoRow
              icon="person-outline"
              label="Delivery partner"
              value={`${partnerName}${deliveryBoy?.vehicleNumber ? ` · ${deliveryBoy.vehicleNumber}` : ""}`}
              right={
                partnerPhone ? (
                  <TouchableOpacity accessibilityRole="button"
                    style={styles.tkCall}
                    onPress={() => Linking.openURL(`tel:${partnerPhone}`)}
                    accessibilityLabel="Call delivery partner"
                  >
                    <Ionicons name="call" size={14} color={pgTheme.colors.onPrimary} />
                    <Text style={styles.tkCallText}>Call</Text>
                  </TouchableOpacity>
                ) : null
              }
            />
          ) : null}
          {deliveryAddress ? (
            <InfoRow icon="location-outline" label="Delivering to" value={typeof deliveryAddress === "string" ? deliveryAddress : deliveryAddress.address} />
          ) : null}
        </View>
      )}

      {/* Stepper — newest first: the top step is the current one */}
      {events.length > 0 && (
        <View style={styles.tkSteps}>
          {events.map((event, i) => {
            const current = i === 0;
            const last = i === events.length - 1;
            return (
              <View key={`${event.status}-${i}`} style={styles.tkStep}>
                <View style={styles.tkStepRail}>
                  <View style={[styles.tkStepDot, current ? styles.tkStepDotCurrent : styles.tkStepDotDone]}>
                    <Ionicons
                      name={current ? "ellipse" : "checkmark"}
                      size={current ? 8 : 12}
                      color={pgTheme.colors.onPrimary}
                    />
                  </View>
                  {!last && <View style={styles.tkStepLine} />}
                </View>
                <View style={[styles.tkStepBody, last && { paddingBottom: 0 }]}>
                  <Text style={[styles.tkStepTitle, current && { color: pgTheme.colors.primary }]}>
                    {event.statusLabel || event.status}
                  </Text>
                  {event.description ? <Text style={styles.tkStepDesc}>{event.description}</Text> : null}
                  {event.timestamp ? (
                    <Text style={styles.tkStepTime}>
                      {new Date(event.timestamp).toLocaleString("en-IN", {
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};


// `trackable` false (failed / expired payment, self-pickup): no Track button.
export default function OrderTracking({ orderId, userId, actions, trackable = true }) {
  const [expanded, setExpanded] = useState(false);
  const [tracking, setTracking] = useState(undefined);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const loadTracking = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const data = await getOrderDeliveryTracking(orderId, userId);
      setTracking(data || null);
    } catch {
      setTracking(null);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const toggle = () => {
    setExpanded(!expanded);
    if (!expanded && tracking === undefined && !loading) loadTracking();
  };

  return (
    <>
      <View style={actions && styles.toolbar}>
        {actions}
        {trackable && <OrderAction
          label={actions ? (expanded ? "Hide" : "Track") : (expanded ? "Hide tracking" : "Track order")}
          accessibilityLabel={expanded ? "Hide tracking" : "Track order"}
          icon={actions ? undefined : expanded ? "chevron-up" : "chevron-down"}
          expanded={expanded}
          onPress={toggle}
          variant={actions ? "pill" : undefined}
          style={actions ? undefined : styles.toggle}
        />}
      </View>
      {expanded && <TrackingTimeline tracking={tracking} loading={loading} failed={failed} onRetry={loadTracking} />}
    </>
  );
}

const styles = StyleSheet.create({
  // Order-list action row: compact pills that wrap instead of squeezing into one line.
  toolbar: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: pgTheme.colors.dividerLine,
  },
  toggle: { alignSelf: "flex-start" },
  trackingError: { alignItems: "center", gap: pgTheme.space.sm, paddingTop: pgTheme.space.md },
  trackingPanel: { paddingBottom: pgTheme.space.xs },
  trackingLoading: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.sm, paddingVertical: 18, justifyContent: "center" },
  trackingLoadingText: { fontSize: pgTheme.type.small.fontSize, color: C.textTer, flexShrink: 1 },

  trackingEmpty: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.sm, paddingVertical: 18, justifyContent: "center" },
  trackingEmptyText: { fontSize: pgTheme.type.small.fontSize, color: C.textTer },


  tkStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
    backgroundColor: pgTheme.colors.accentTint,
    borderRadius: pgTheme.radius.button,
    paddingHorizontal: pgTheme.spacing.cardPadding,
    paddingVertical: 11,
    marginTop: 14,
  },
  tkStatusText: { ...pgTheme.textStyles.headline, color: pgTheme.colors.accentGoldInk, flex: 1 },
  tkInfo: {
    marginTop: pgTheme.space.md,
    borderRadius: pgTheme.radius.card,
    backgroundColor: pgTheme.colors.bgSubtle, // flat panel, no outline
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: pgTheme.space.xs,
  },
  tkRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 },
  tkRowIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: pgTheme.colors.champagne,
    alignItems: "center",
    justifyContent: "center",
  },
  tkRowLabel: { fontSize: pgTheme.type.caption.fontSize, color: pgTheme.colors.textMuted },
  tkRowValue: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: pgTheme.colors.text, marginTop: 1 },
  tkCall: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.xs,
    // Call: primary small button (green is for status only).
    backgroundColor: pgTheme.colors.actionPrimary,
    borderRadius: pgTheme.button.radius,
    paddingHorizontal: pgTheme.button.paddingX.sm,
    height: pgTheme.button.height.sm,
  },
  tkCallText: { fontSize: pgTheme.button.fontSize.sm, fontWeight: pgTheme.button.fontWeight, color: pgTheme.colors.onActionPrimary },
  tkSteps: { marginTop: pgTheme.space.lg, paddingLeft: 2, paddingTop: 2 },
  tkStep: { flexDirection: "row", gap: pgTheme.space.md },
  tkStepRail: { alignItems: "center", width: 22 },
  tkStepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  tkStepDotDone: { backgroundColor: pgTheme.colors.success },
  tkStepDotCurrent: {
    backgroundColor: pgTheme.colors.primary,
    borderWidth: 4,
    borderColor: pgTheme.colors.primaryBorder,
    width: 24,
    height: 24,
    borderRadius: pgTheme.radius.md,
  },
  tkStepLine: { width: 2, flex: 1, backgroundColor: pgTheme.colors.successBorder, marginVertical: 2 },
  tkStepBody: { flex: 1, paddingBottom: pgTheme.space.lg },
  tkStepTitle: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: pgTheme.colors.text },
  tkStepDesc: { fontSize: pgTheme.type.small.fontSize, color: pgTheme.colors.textSecondary, marginTop: 2, lineHeight: 16 },
  tkStepTime: { fontSize: pgTheme.type.caption.fontSize, color: pgTheme.colors.textMuted, marginTop: 3 },


});
