import * as pgTheme from "../theme";
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import { selectAccessToken } from '../../store/authSlice';
import PgLayout from '../components/PgLayout';
import FadeSlideIn from '../components/FadeSlideIn';
import { downloadInvoicePDF, openInvoicePDF, shareInvoicePDF, invoiceErrorMessage, canAccessOrderInvoice } from '../../utils/downloadInvoice';


const C = {
  bg: pgTheme.colors.bg,
  surface: pgTheme.colors.bg,
  border: pgTheme.colors.border,
  gold: pgTheme.colors.primary,
  goldDim: pgTheme.colors.goldWash,
  goldDimBorder: pgTheme.colors.goldEdge,
  textPri: pgTheme.colors.text,
  textSec: pgTheme.colors.textMuted,
  textTer: pgTheme.colors.textDisabled,
  success: pgTheme.colors.success,
  successBg: pgTheme.colors.successTint,
};

const Row = ({ label, value, bold }) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={[styles.rowValue, bold && styles.rowValueBold]}>{value}</Text>
  </View>
);

const PgInvoiceDetailsScreen = ({ navigation, route }) => {
  const accessToken = useSelector(selectAccessToken);
  const { order } = route?.params || {};
  const [downloading, setDownloading] = React.useState(false);
  const [sharing, setSharing] = React.useState(false);
  const invoiceBusyRef = React.useRef(false);

  // Leave via an effect — navigating during render is a React side-effect
  // bug (warning + possible double pop).
  React.useEffect(() => {
    if (order) return;
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('PgOrders');
  }, [order, navigation]);

  if (!order) return null;

  const orderNumber = order.orderNumber || order.orderId || '';
  const displayOrderId = orderNumber.toString().slice(-6);
  const showInvoiceActions = Boolean(orderNumber) && canAccessOrderInvoice(order.orderStatus);
  const orderDate = new Date(
    order.paymentExpiry || order.createdAt || order.orderDate
  ).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const handleDownloadPDF = async () => {
    if (!showInvoiceActions || invoiceBusyRef.current) return;
    if (!accessToken) {
      Alert.alert('Error', 'Session expired. Please login again.');
      return;
    }

    invoiceBusyRef.current = true;
    setDownloading(true);
    try {
      const fileUri = await downloadInvoicePDF(orderNumber, accessToken);
      Alert.alert('Success', 'Invoice downloaded successfully', [
        {
          text: 'Open',
          onPress: async () => {
            try {
              await openInvoicePDF(fileUri);
            } catch (e) {
              Alert.alert('Error', e.message);
            }
          },
        },
        { text: 'Close' },
      ]);
    } catch (error) {
      const message = invoiceErrorMessage(error, order.orderStatus);
      if (message) Alert.alert('Download Failed', message);
    } finally {
      invoiceBusyRef.current = false;
      setDownloading(false);
    }
  };

  const handleSharePDF = async () => {
    if (!showInvoiceActions || invoiceBusyRef.current) return;
    if (!accessToken) {
      Alert.alert('Error', 'Session expired. Please login again.');
      return;
    }

    invoiceBusyRef.current = true;
    setSharing(true);
    try {
      const fileUri = await downloadInvoicePDF(orderNumber, accessToken);
      await shareInvoicePDF(fileUri);
    } catch (error) {
      const message = invoiceErrorMessage(error, order.orderStatus);
      if (message) Alert.alert('Share Failed', message);
    } finally {
      invoiceBusyRef.current = false;
      setSharing(false);
    }
  };

  return (
    <PgLayout
      title={`${showInvoiceActions ? "Invoice" : "Order"} #${displayOrderId}`}
      showBack
      onBack={() => navigation.goBack()}
      hideLogo
    >
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <FadeSlideIn>
        {/* Header Card */}
        <View style={styles.headerCard}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.invoiceTitle}>{showInvoiceActions ? "INVOICE" : "ORDER"}</Text>
              <Text style={styles.invoiceNumber}>#{displayOrderId}</Text>
            </View>
            <View style={styles.statusBadge}>
              <Ionicons name="checkmark-circle" size={16} color={C.success} />
              <Text style={styles.statusText}>{order.orderStatus}</Text>
            </View>
          </View>
          <Text style={styles.dateText}>Date: {orderDate}</Text>
        </View>

        {/* Customer Details */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>CUSTOMER DETAILS</Text>
          <Row label="Name" value={order.userName || '—'} />
          <Row label="Email" value={order.userEmail || '—'} />
          <Row label="Phone" value={order.phoneNumber || '—'} />
        </View>

        {/* Order Items */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>ORDER ITEMS</Text>
          {order.items?.map((item, index) => (
            <View key={index} style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <Text style={styles.itemName}>{item.productName}</Text>
                <Text style={styles.itemPrice}>
                  ₹{Number(item.price || 0).toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.itemDetails}>
                <Text style={styles.itemDetail}>Qty: {item.quantity || 1}</Text>
                <Text style={styles.itemDetail}>
                  Weight: {item.weight || '—'}g
                </Text>
                <Text style={styles.itemDetail}>
                  Purity: {item.purity || '—'}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Payment Summary */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>PAYMENT SUMMARY</Text>
          <Row label="Subtotal" value={`₹${Number(order.totalAmount || 0).toLocaleString('en-IN')}`} />
          <Row label="Payment Mode" value={order.paymentMode || '—'} />
          <Row label="Payment Status" value={order.paymentStatus || '—'} />
          <View style={styles.divider} />
          <Row 
            label="Total Amount" 
            value={`₹${Number(order.totalAmount || 0).toLocaleString('en-IN')}`}
            bold
          />
        </View>

        {/* Delivery Details */}
        {order.delivery && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>DELIVERY ADDRESS</Text>
            <Text style={styles.addressText}>
              {order.delivery.address || '—'}
            </Text>
          </View>
        )}

        {/* Action Buttons */}
        {showInvoiceActions && (
          <View style={styles.actionRow}>
            <TouchableOpacity accessibilityRole="button"
              style={[styles.actionBtn, (downloading || sharing) && styles.actionBtnDisabled]}
              onPress={handleDownloadPDF}
              disabled={downloading || sharing}
            >
              {downloading ? (
                <ActivityIndicator size="small" color={pgTheme.colors.buyNowInk} />
              ) : (
                <Ionicons name="download-outline" size={20} color={pgTheme.colors.buyNowInk} />
              )}
              <Text style={styles.actionBtnText}>
                {downloading ? 'Downloading...' : 'Download'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button"
              style={[styles.actionBtn, (downloading || sharing) && styles.actionBtnDisabled]}
              onPress={handleSharePDF}
              disabled={downloading || sharing}
            >
              {sharing ? (
                <ActivityIndicator size="small" color={pgTheme.colors.buyNowInk} />
              ) : (
                <Ionicons name="share-outline" size={20} color={pgTheme.colors.buyNowInk} />
              )}
              <Text style={styles.actionBtnText}>
                {sharing ? 'Sharing...' : 'Share'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 40 }} />
        </FadeSlideIn>
      </ScrollView>
    </PgLayout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg,
  },

  headerCard: {
    backgroundColor: C.surface,
    margin: pgTheme.space.lg,
    marginBottom: pgTheme.space.md,
    padding: 20,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderColor: C.border,
  },

  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: pgTheme.space.md,
  },

  invoiceTitle: {
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: '600',
    color: C.textTer,
    letterSpacing: 1,
  },

  invoiceNumber: {
    fontSize: pgTheme.type.display.fontSize,
    fontWeight: '700',
    color: C.textPri,
    marginTop: pgTheme.space.xs,
  },

  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.successBg,
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: 6,
    borderRadius: 20,
  },

  statusText: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: '600',
    color: C.success,
  },

  dateText: {
    fontSize: pgTheme.type.body.fontSize,
    color: C.textSec,
  },

  card: {
    backgroundColor: C.surface,
    marginHorizontal: pgTheme.space.lg,
    marginBottom: pgTheme.space.md,
    padding: pgTheme.space.lg,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderColor: C.border,
  },

  cardTitle: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: '600',
    color: C.textTer,
    letterSpacing: 1,
    marginBottom: pgTheme.space.md,
  },

  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: pgTheme.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: pgTheme.colors.divider,
  },

  rowLabel: {
    fontSize: pgTheme.type.body.fontSize,
    color: C.textSec,
  },

  rowValue: {
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: '500',
    color: C.textPri,
    textAlign: 'right',
    flex: 1,
    marginLeft: pgTheme.space.lg,
  },

  rowValueBold: {
    fontSize: pgTheme.type.title.fontSize,
    fontWeight: '700',
    color: C.textPri,
  },

  divider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: pgTheme.space.sm,
  },

  itemCard: {
    backgroundColor: pgTheme.colors.divider,
    padding: pgTheme.space.md,
    borderRadius: pgTheme.radius.sm,
    marginBottom: pgTheme.space.sm,
  },

  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: pgTheme.space.sm,
  },

  itemName: {
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: '600',
    color: C.textPri,
    flex: 1,
  },

  itemPrice: {
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: '700',
    color: pgTheme.colors.primary,
  },

  itemDetails: {
    flexDirection: 'row',
    gap: pgTheme.space.md,
  },

  itemDetail: {
    fontSize: pgTheme.type.caption.fontSize,
    color: C.textSec,
  },

  addressText: {
    fontSize: pgTheme.type.body.fontSize,
    color: C.textPri,
    lineHeight: 20,
  },

  actionRow: {
    flexDirection: 'row',
    gap: pgTheme.space.md,
    marginHorizontal: pgTheme.space.lg,
    marginTop: pgTheme.space.sm,
  },

  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: pgTheme.space.sm,
    backgroundColor: pgTheme.colors.buyNowBg,
    paddingVertical: 14,
    borderRadius: pgTheme.radius.md,
  },

  actionBtnDisabled: {
    opacity: 0.6,
  },

  actionBtnText: {
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: '600',
    color: pgTheme.colors.buyNowInk,
  },
});

export default PgInvoiceDetailsScreen;
