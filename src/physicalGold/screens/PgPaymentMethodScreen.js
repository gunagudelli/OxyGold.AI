/**
 * Physical Gold Payment Method Selection Screen
 * Allows user to choose between Wallet and UPI (Cashfree)
 * Production-ready with proper styling and error handling
 */

import { GoldFill, GOLD_DARK } from '../components/PgActionButton';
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
import { colors as themeColors } from "../theme";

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
      color: themeColors.primary,
      badge: 'Recommended',
    },
    {
      id: 'WALLET',
      name: 'Digital Wallet',
      description: 'Use your wallet balance',
      icon: 'wallet-outline',
      color: '#1F8A4C',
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
      console.error('[PaymentMethod] Error:', error);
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
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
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
            <TouchableOpacity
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
          <Ionicons name="information-circle" size={20} color={themeColors.primary} />
          <Text style={styles.infoText}>
            Your payment is secure and encrypted. We accept all major payment methods.
          </Text>
        </View>

        {/* Security Badge */}
        <View style={styles.securityBadge}>
          <Ionicons name="shield-checkmark" size={18} color="#1F8A4C" />
          <Text style={styles.securityText}>256-bit SSL encrypted • 100% secure</Text>
        </View>
        </FadeSlideIn>
      </ScrollView>

      {/* Footer Button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.continueBtn, loading && styles.continueBtnDisabled]}
          onPress={handleContinue}
          disabled={loading}
          activeOpacity={0.85}
        >
          <GoldFill />
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.continueBtnText}>Continue to Checkout</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitle: { fontSize: 18, fontWeight: '600', color: '#FFFFFF' },

  content: { paddingHorizontal: 16, paddingVertical: 20, paddingBottom: 100 },

  summaryCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: themeColors.border,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryLabel: { fontSize: 13, color: themeColors.textMuted, fontWeight: '500' },
  summaryValue: { fontSize: 14, fontWeight: '600', color: themeColors.text },

  methodsContainer: { marginBottom: 24 },
  methodsTitle: { fontSize: 16, fontWeight: '600', color: themeColors.text, marginBottom: 14 },

  methodCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: themeColors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  methodCardActive: {
    borderColor: themeColors.primary,
    backgroundColor: themeColors.bgSubtle,
  },

  methodLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  methodIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },

  methodTextContainer: { flex: 1 },
  methodNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  methodName: { fontSize: 15, fontWeight: '600', color: themeColors.text },
  badge: {
    backgroundColor: '#EAF8F1',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 10, color: '#1F8A4C', fontWeight: '500' },
  methodDescription: { fontSize: 12, color: themeColors.textMuted },

  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: themeColors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioButtonActive: {
    borderColor: themeColors.primary,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: themeColors.primary,
  },

  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: themeColors.bgSubtle,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  infoText: { fontSize: 12, color: themeColors.textMuted, flex: 1, lineHeight: 16 },

  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EAF8F1',
    borderWidth: 1,
    borderColor: '#1F8A4C',
    padding: 12,
    borderRadius: 8,
  },
  securityText: { fontSize: 12, color: '#1F8A4C', marginLeft: 8, fontWeight: '500' },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: themeColors.footerBg,
    borderTopWidth: 1,
    borderTopColor: themeColors.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  continueBtn: {
    backgroundColor: GOLD_DARK,
    overflow: 'hidden',
    paddingVertical: 16,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  continueBtnDisabled: { opacity: 0.6 },
  continueBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});

export default PgPaymentMethodScreen;
