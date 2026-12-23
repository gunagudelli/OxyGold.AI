import * as pgTheme from "../theme";
import React, { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  BackHandler
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import PgLayout from '../components/PgLayout';
import PgLoader from '../components/PgLoader';
import FadeSlideIn from '../components/FadeSlideIn';
import { getOrderDetails } from '../api/physicalGoldApi';
import { selectUserId } from '../../store/authSlice';


const PgPaymentStatusScreen = ({ navigation, route }) => {
  const [status, setStatus] = useState('LOADING');
  const [attempt, setAttempt] = useState(0);
  const [campaignEligibility, setCampaignEligibility] = useState(null);
  const userId = useSelector(selectUserId);

  const {
    orderId,
    orderNumber,
    txnId,
    totalAmount,
  } = route?.params || {};

  // Checkout already placed the COD order. Only retry this read when the
  // confirmation is unavailable.
  useEffect(() => {
    let active = true;
    if (!orderId) {
      setStatus('UNAVAILABLE');
      return;
    }
    getOrderDetails(orderId)
      .then((order) => {
        if (active) {
          setStatus(order ? 'SUCCESS' : 'UNAVAILABLE');
          if (order?.campaignEligibility) setCampaignEligibility(order.campaignEligibility);
        }
      })
      .catch(() => {
        if (active) setStatus('UNAVAILABLE');
      });
    return () => { active = false; };
  }, [orderId, attempt]);

  // Android back would return to Checkout, whose order is already placed.
  // Treat it like "Continue Shopping" instead.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused()) return false;
      navigation.navigate('PgHome', { userId });
      return true;
    });
    return () => sub.remove();
  }, [navigation, userId]);

  const handleTrackOrder = () => {
    navigation.navigate('PgOrders', { userId });
  };

  const handleContinueShopping = () => {
    navigation.navigate('PgHome', { userId });
  };

  const handleRetry = () => {
    setStatus('LOADING');
    setAttempt((previous) => previous + 1);
  };

  if (status === 'LOADING') {
    return (
      <PgLayout title="Order Status" showBack={false}>
        <View style={styles.container}>
          <View style={styles.loadingContent}>
            <PgLoader label="Confirming Order..." fullscreen={false} />
            <Text style={styles.loadingSubtext}>Please wait a moment</Text>
          </View>
        </View>
      </PgLayout>
    );
  }

  if (status === 'SUCCESS') {
    return (
      <PgLayout title="Order Confirmed" showBack={false}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <FadeSlideIn>
          {/* Success Icon */}
          <View style={styles.successContainer}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark" size={40} color={pgTheme.colors.success} />
            </View>
            <Text accessibilityRole="header" style={styles.successTitle}>Order Confirmed!</Text>
            <Text style={styles.successSubtitle}>Your order has been placed successfully</Text>
          </View>

          {/* Order Details */}
          <View style={styles.detailsBox}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Order Number</Text>
              <Text style={styles.detailValue}>{String(orderNumber || '')}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Transaction ID</Text>
              <Text style={styles.detailValue} numberOfLines={1}>{String(txnId || '')}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Total Amount</Text>
              <Text style={styles.detailValue}>₹{String(totalAmount?.toLocaleString('en-IN') || '0')}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Payment Method</Text>
              <Text style={[styles.detailValue, styles.statusSuccess]}>Cash on Delivery</Text>
            </View>
          </View>

          {campaignEligibility?.status === 'ELIGIBLE' && (
            <TouchableOpacity
              style={{
                marginTop: 14,
                padding: 14,
                borderRadius: 14,
                backgroundColor: pgTheme.colors.champagne,
                borderWidth: 1,
                borderColor: pgTheme.colors.brandGold,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
              onPress={() => navigation.navigate('PgCampaigns')}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <Ionicons name="sparkles" size={20} color={pgTheme.colors.brandGold} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: pgTheme.colors.text }}>
                    Campaign Entry Minted!
                  </Text>
                  <Text style={{ fontSize: 12, color: pgTheme.colors.textMuted }}>
                    Eligible for {campaignEligibility.campaignName || 'Active Campaign'}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={pgTheme.colors.primary} />
            </TouchableOpacity>
          )}

          {/* Action Buttons */}
          <View style={styles.btnRow}>
            <TouchableOpacity accessibilityRole="button"
              style={styles.secondaryBtn}
              onPress={handleContinueShopping}
              activeOpacity={0.85}
            >
              <Text style={styles.secondaryBtnText}>Continue Shopping</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button"
              style={styles.primaryBtn}
              onPress={handleTrackOrder}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryBtnText}>Track My Order</Text>
            </TouchableOpacity>
          </View>
          </FadeSlideIn>
        </ScrollView>
      </PgLayout>
    );
  }

  if (status === 'UNAVAILABLE') {
    return (
      <PgLayout title="Order Status" showBack={false}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <FadeSlideIn>
          {/* Failed Icon */}
          <View style={styles.failedContainer}>
            <View style={styles.failedIcon}>
              <Ionicons name="time-outline" size={40} color={pgTheme.colors.danger} />
            </View>
            <Text accessibilityRole="header" style={styles.failedTitle}>Confirmation Unavailable</Text>
            <Text style={styles.failedSubtitle}>We couldn't load your order confirmation. You can retry the status check or look for the order in My Orders.</Text>
          </View>

          {/* Error Details */}
          <View style={styles.detailsBox}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Order Number</Text>
              <Text style={styles.detailValue}>{String(orderNumber || '')}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Total Amount</Text>
              <Text style={styles.detailValue}>₹{String(totalAmount?.toLocaleString('en-IN') || '0')}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Order Status</Text>
              <Text style={[styles.detailValue, styles.statusFailed]}>Unavailable</Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.btnRow}>
            <TouchableOpacity accessibilityRole="button"
              style={styles.secondaryBtn}
              onPress={handleTrackOrder}
              activeOpacity={0.85}
            >
              <Text style={styles.secondaryBtnText}>My Orders</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button"
              style={styles.primaryBtn}
              onPress={orderId ? handleRetry : handleContinueShopping}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryBtnText}>{orderId ? 'Retry' : 'Continue Shopping'}</Text>
            </TouchableOpacity>
          </View>
          </FadeSlideIn>
        </ScrollView>
      </PgLayout>
    );
  }
};

const C = {
  bg: pgTheme.colors.bg,
  surface: pgTheme.colors.bg,
  border: pgTheme.colors.border,
  gold: pgTheme.colors.primary,
  textPri: pgTheme.colors.text,
  textSec: pgTheme.colors.textMuted,
  textTer: pgTheme.colors.textDisabled,
};

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: pgTheme.space.xl, paddingHorizontal: pgTheme.space.lg },
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  loadingContent: { alignItems: 'center', gap: pgTheme.space.lg },
  loadingText: { fontSize: pgTheme.type.title.fontSize, fontWeight: '600', color: C.textPri },
  loadingSubtext: { fontSize: pgTheme.type.body.fontSize, color: C.textSec, textAlign: 'center' },

  successContainer: { alignItems: 'center', marginTop: 20, marginBottom: pgTheme.space.xl, gap: pgTheme.space.sm },
  successIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: pgTheme.colors.successTint,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: pgTheme.space.xs,
  },
  checkmark: { fontSize: pgTheme.type.hero.fontSize, color: pgTheme.colors.success, fontWeight: '700' },
  successTitle: { fontSize: pgTheme.type.heading.fontSize, fontWeight: '700', color: C.textPri },
  successSubtitle: { fontSize: pgTheme.type.body.fontSize, color: C.textSec, textAlign: 'center' },

  failedContainer: { alignItems: 'center', marginTop: 20, marginBottom: pgTheme.space.xl, gap: pgTheme.space.sm },
  failedIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: pgTheme.colors.dangerTint,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: pgTheme.space.xs,
  },
  xmark: { fontSize: pgTheme.type.hero.fontSize, color: pgTheme.colors.danger, fontWeight: '700' },
  failedTitle: { fontSize: pgTheme.type.heading.fontSize, fontWeight: '700', color: C.textPri },
  failedSubtitle: { fontSize: pgTheme.type.body.fontSize, color: C.textSec, textAlign: 'center' },

  detailsBox: {
    backgroundColor: C.surface,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    marginBottom: 20,
    gap: 10,
  },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailLabel: { fontSize: pgTheme.type.body.fontSize, color: C.textSec, fontWeight: '500' },
  detailValue: { fontSize: pgTheme.type.body.fontSize, fontWeight: '600', color: C.textPri, flex: 1, textAlign: 'right', marginLeft: pgTheme.space.md },
  statusSuccess: { color: pgTheme.colors.success },
  statusFailed: { color: pgTheme.colors.danger },
  divider: { height: 1, backgroundColor: C.border },

  btnRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  primaryBtn: {
    minHeight: pgTheme.layout.touchTarget,
    flex: 1,
    maxWidth: 160,
    backgroundColor: pgTheme.colors.cta,
    paddingVertical: pgTheme.space.sm,
    borderRadius: pgTheme.radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtnText: { color: pgTheme.colors.onCta, fontSize: pgTheme.type.body.fontSize, fontWeight: '600' },

  secondaryBtn: {
    minHeight: pgTheme.layout.touchTarget,
    flex: 1,
    maxWidth: 160,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: pgTheme.space.sm,
    borderRadius: pgTheme.radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryBtnText: { color: C.textPri, fontSize: pgTheme.type.body.fontSize, fontWeight: '600' },
});

export default PgPaymentStatusScreen;
