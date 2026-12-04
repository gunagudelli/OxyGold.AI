import * as pgTheme from "../theme";
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import { selectAccessToken } from '../../store/authSlice';
import { BASE_URL } from '../../constants/api';
import PgLayout from '../components/PgLayout';
import PgLoader from '../components/PgLoader';
import { downloadInvoicePDF, openInvoicePDF, invoiceErrorMessage } from '../../utils/downloadInvoice';

import { logger } from '../../utils/logger';

const C = {
  bg: pgTheme.colors.bg,
  surface: pgTheme.colors.bg,
  border: pgTheme.colors.border,
  gold: pgTheme.colors.primary,
  textPri: pgTheme.colors.text,
  textSec: pgTheme.colors.textMuted,
  textTer: pgTheme.colors.textDisabled,
  error: pgTheme.colors.danger,
};

const PgInvoiceViewerScreen = ({ navigation, route }) => {
  const accessToken = useSelector(selectAccessToken);
  const { orderNumber } = route?.params || {};

  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [webViewKey, setWebViewKey] = useState(0);
  const [error, setError] = useState(null);

  const invoiceUrl = `${BASE_URL}/oxygold-api/invoices/${orderNumber}/pdf/preview`;

  useEffect(() => {
    if (!orderNumber) {
      Alert.alert('Error', 'Order number is required');
      if (navigation.canGoBack()) navigation.goBack();
      else navigation.navigate('PgOrders');
    }
  }, [navigation, orderNumber]);

  if (!orderNumber) return null;

  const handleDownload = async () => {
    if (!accessToken) {
      Alert.alert('Error', 'Session expired. Please login again.');
      return;
    }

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
      logger.error('[Invoice Viewer Download Error]', error.message);
      const message = invoiceErrorMessage(error);
      if (message) Alert.alert('Download Failed', message);
    } finally {
      setDownloading(false);
    }
  };

  const handleWebViewError = (syntheticEvent) => {
    const { nativeEvent } = syntheticEvent;
    logger.error('[WebView Error]', nativeEvent);
    setError('Failed to load invoice');
    setLoading(false);
  };

  const handleWebViewHttpError = (syntheticEvent) => {
    const { nativeEvent } = syntheticEvent;
    logger.error('[WebView HTTP Error]', nativeEvent);
    
    if (nativeEvent.statusCode === 401) {
      setError('Session expired. Please login again.');
      Alert.alert('Error', 'Session expired. Please login again.');
      navigation.goBack();
    } else if (nativeEvent.statusCode === 404) {
      setError('Invoice not found');
    } else if (nativeEvent.statusCode === 500) {
      setError('Server error. Invoice endpoint may not be available.');
    } else {
      setError(`Failed to load invoice (${nativeEvent.statusCode})`);
    }
    setLoading(false);
  };

  return (
    <PgLayout
      title={`Invoice #${orderNumber?.toString().slice(-6)}`}
      showBack
      onBack={() => navigation.goBack()}
      hideLogo
    >
      <View style={styles.container}>
        {/* Header Actions */}
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button"
            style={[styles.actionBtn, downloading && styles.actionBtnDisabled]}
            onPress={handleDownload}
            disabled={downloading}
          >
            {downloading ? (
              <ActivityIndicator size="small" color={C.gold} />
            ) : (
              <Ionicons name="download-outline" size={20} color={C.gold} />
            )}
            <Text style={styles.actionBtnText}>
              {downloading ? 'Downloading...' : 'Download'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Error State */}
        {error && (
          <View style={styles.errorContainer}>
            <Ionicons name="alert-circle-outline" size={48} color={C.error} />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity accessibilityRole="button"
              style={styles.retryBtn}
              onPress={() => {
                setError(null);
                setLoading(true);
                setWebViewKey(webViewKey + 1);
              }}
            >
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* WebView */}
        {!error && (
          <View style={styles.webViewContainer}>
            <WebView
              key={webViewKey}
              source={{
                uri: invoiceUrl,
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                },
              }}
              style={styles.webView}
              startInLoadingState
              renderLoading={() => (
                <View style={styles.loadingContainer}>
                  <PgLoader label="Loading invoice..." fullscreen={false} />
                </View>
              )}
              onError={handleWebViewError}
              onHttpError={handleWebViewHttpError}
              onLoadEnd={() => setLoading(false)}
              javaScriptEnabled
              domStorageEnabled
              scalesPageToFit
              originWhitelist={['*']}
              mixedContentMode="always"
            />
          </View>
        )}
      </View>
    </PgLayout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg,
  },

  header: {
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingHorizontal: pgTheme.space.lg,
    paddingVertical: pgTheme.space.md,
    flexDirection: 'row',
    gap: 10,
  },

  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: pgTheme.space.sm,
    backgroundColor: C.bg,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: C.border,
  },

  actionBtnDisabled: {
    opacity: 0.6,
  },

  actionBtnText: {
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: '600',
    color: C.textPri,
  },

  webViewContainer: {
    flex: 1,
    backgroundColor: pgTheme.colors.bg,
  },

  webView: {
    flex: 1,
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: pgTheme.colors.bg,
  },

  loadingText: {
    marginTop: pgTheme.space.md,
    fontSize: pgTheme.type.label.fontSize,
    color: C.textSec,
  },

  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: pgTheme.colors.bg,
    paddingHorizontal: 20,
  },

  errorText: {
    marginTop: pgTheme.space.lg,
    fontSize: pgTheme.type.label.fontSize,
    color: C.textSec,
    textAlign: 'center',
  },

  retryBtn: {
    marginTop: 20,
    backgroundColor: pgTheme.colors.buyNowBg,
    borderRadius: 10,
    paddingHorizontal: pgTheme.space.xl,
    paddingVertical: pgTheme.space.md,
  },

  retryBtnText: {
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: '600',
    color: pgTheme.colors.buyNowInk,
  },
});

export default PgInvoiceViewerScreen;
