import * as pgTheme from "../theme";
/**
 * Physical Gold Payment Method Selection Screen
 * Allows user to choose between Wallet and UPI (Cashfree)
 * Production-ready with proper styling and error handling
 */

import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  ActivityIndicator, Alert, StatusBar
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { PG_HEADER_GRADIENT } from '../constants/physicalGoldColors';
import FadeSlideIn from '../components/FadeSlideIn';
import { logger } from '../../utils/logger';

const PgPaymentMethodScreen = ({ navigation, route }) => {
  const { userId, accessToken, cartTotal, cartItems } = route?.params || {};
  const [selectedMethod, setSelectedMethod] = useState('CASHFREE');
  const [loading, setLoading] = useState(false);
  const insets = useSafeAreaInsets();

  const paymentMethods = [
    {
      id: 'CASHFREE',
      name: 'UPI Payment',
      description: 'Pay using UPI via Cashfree',
      icon: 'phone-portrait-outline',
      color: pgTheme.colors.primary,
      badge: 'Recommended',
    },
    {
      id: 'WALLET',
      name: 'Digital Wallet',
      description: 'Use your wallet balance',
      icon: 'wallet-outline',
      color: pgTheme.colors.success,
      badge: null,
    },
  ];

  const handleContinue = async () => {
    if (!selectedMethod) {
      Alert.alert('Error', 'Please select a payment method');
      return;
    }

    setLoading(true);
    try {

      // Navigate to checkout with selected payment method
      navigation.navigate('PgCheckout', {
        userId,
        accessToken,
        cartTotal,
        cartItems,
        paymentMode: selectedMethod,
      });
    } catch (error) {
      logger.error('[PaymentMethod] Error:', error);
      Alert.alert('Error', 'Failed to proceed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['bottom', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor={PG_HEADER_GRADIENT[0]} />

      <LinearGradient
        colors={PG_HEADER_GRADIENT}
        style={[styles.header, { paddingTop: insets.top + 12 }]}
      >
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Previous" onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={pgTheme.colors.onPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Payment Method</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn>
        {/* Order Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Order Total</Text>
            <Text style={styles.summaryValue}>₹{cartTotal?.toLocaleString('en-IN') || '0'}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Items</Text>
            <Text style={styles.summaryValue}>{cartItems?.length || 0}</Text>
          </View>
        </View>

        {/* Payment Methods */}
        <View style={styles.methodsContainer}>
          <Text style={styles.methodsTitle}>Select Payment Method</Text>
          
          {paymentMethods.map((method) => (
            <TouchableOpacity accessibilityRole="button"
              key={method.id}
              style={[
                styles.methodCard,
                selectedMethod === method.id && styles.methodCardActive,
              ]}
              onPress={() => setSelectedMethod(method.id)}
              activeOpacity={0.7}
            >
              {/* Left Section - Icon & Text */}
              <View style={styles.methodLeft}>
                <View
                  style={[
                    styles.methodIcon,
                    { backgroundColor: method.color + '15' },
                  ]}
                >
                  <Ionicons name={method.icon} size={24} color={method.color} />
                </View>
                
                <View style={styles.methodTextContainer}>
                  <View style={styles.methodNameRow}>
                    <Text style={styles.methodName}>{method.name}</Text>
                    {method.badge && (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{method.badge}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.methodDescription}>{method.description}</Text>
                </View>
              </View>

              {/* Right Section - Radio Button */}
              <View
                style={[
                  styles.radioButton,
                  selectedMethod === method.id && styles.radioButtonActive,
                ]}
              >
                {selectedMethod === method.id && (
                  <View style={styles.radioDot} />
                )}
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Info Box */}
        <View style={styles.infoBox}>
          <Ionicons name="information-circle" size={20} color={pgTheme.colors.primary} />
          <Text style={styles.infoText}>
            Your payment is secure and encrypted. We accept all major payment methods.
          </Text>
        </View>

        {/* Security Badge */}
        <View style={styles.securityBadge}>
          <Ionicons name="shield-checkmark" size={18} color={pgTheme.colors.success} />
          <Text style={styles.securityText}>256-bit SSL encrypted • 100% secure</Text>
        </View>
        </FadeSlideIn>
      </ScrollView>

      {/* Footer Button */}
      <View style={styles.footer}>
        <TouchableOpacity accessibilityRole="button"
          style={[styles.continueBtn, loading && styles.continueBtnDisabled]}
          onPress={handleContinue}
          disabled={loading}
          activeOpacity={0.85}
        >

          {loading ? (
            <ActivityIndicator color={pgTheme.colors.onCheckoutCta} size="small" />
          ) : (
            <Text style={styles.continueBtnText}>Continue to Checkout</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: pgTheme.colors.background },
  
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: pgTheme.space.lg,
    paddingVertical: pgTheme.space.md,
  },
  headerTitle: { fontSize: pgTheme.type.heading.fontSize, fontWeight: '600', color: pgTheme.colors.onPrimary },

  content: { paddingHorizontal: pgTheme.space.lg, paddingVertical: 20, paddingBottom: 100 },

  summaryCard: {
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.md,
    padding: pgTheme.space.lg,
    marginBottom: pgTheme.space.xl,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: pgTheme.space.md,
  },
  summaryLabel: { fontSize: pgTheme.type.body.fontSize, color: pgTheme.colors.textMuted, fontWeight: '500' },
  summaryValue: { fontSize: pgTheme.type.label.fontSize, fontWeight: '600', color: pgTheme.colors.text },

  methodsContainer: { marginBottom: pgTheme.space.xl },
  methodsTitle: { fontSize: pgTheme.type.title.fontSize, fontWeight: '600', color: pgTheme.colors.text, marginBottom: 14 },

  methodCard: {
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.md,
    padding: pgTheme.space.lg,
    marginBottom: pgTheme.space.md,
    borderWidth: 1.5,
    borderColor: pgTheme.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  methodCardActive: {
    borderColor: pgTheme.colors.primary,
    backgroundColor: pgTheme.colors.bgSubtle,
  },

  methodLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: pgTheme.space.md,
  },
  methodIcon: {
    width: 48,
    height: 48,
    borderRadius: pgTheme.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },

  methodTextContainer: { flex: 1 },
  methodNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: pgTheme.space.sm,
    marginBottom: pgTheme.space.xs,
  },
  methodName: { fontSize: pgTheme.type.price.fontSize, fontWeight: '600', color: pgTheme.colors.text },
  badge: {
    backgroundColor: pgTheme.colors.successTint,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { fontSize: pgTheme.type.caption.fontSize, color: pgTheme.colors.success, fontWeight: '500' },
  methodDescription: { fontSize: pgTheme.type.small.fontSize, color: pgTheme.colors.textMuted },

  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: pgTheme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioButtonActive: {
    borderColor: pgTheme.colors.primary,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: pgTheme.colors.primary,
  },

  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: pgTheme.colors.bgSubtle,
    borderRadius: pgTheme.radius.sm,
    padding: pgTheme.space.md,
    marginBottom: pgTheme.space.md,
    gap: 10,
  },
  infoText: { fontSize: pgTheme.type.small.fontSize, color: pgTheme.colors.textMuted, flex: 1, lineHeight: 16 },

  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: pgTheme.colors.successTint,
    borderWidth: 1,
    borderColor: pgTheme.colors.success,
    padding: pgTheme.space.md,
    borderRadius: pgTheme.radius.sm,
  },
  securityText: { fontSize: pgTheme.type.small.fontSize, color: pgTheme.colors.success, marginLeft: pgTheme.space.sm, fontWeight: '500' },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: pgTheme.colors.footerBg,
    borderTopWidth: 1,
    borderTopColor: pgTheme.colors.border,
    paddingHorizontal: pgTheme.space.lg,
    paddingVertical: pgTheme.space.md,
  },
  continueBtn: {
    minHeight: pgTheme.layout.touchTarget,
    backgroundColor: pgTheme.colors.checkoutCta,
    overflow: 'hidden',
    paddingVertical: pgTheme.space.sm,
    borderRadius: pgTheme.radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  continueBtnDisabled: { opacity: 0.6 },
  continueBtnText: { color: pgTheme.colors.onCheckoutCta, fontSize: pgTheme.type.price.fontSize, fontWeight: '700' },
});

export default PgPaymentMethodScreen;
