import * as pgTheme from "../theme";
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  FlatList,
  Modal,
  TextInput,
  Alert,
  Image,
  ScrollView,
  Keyboard,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSelector } from 'react-redux';
import { Ionicons } from '@expo/vector-icons';
import { selectUserId } from '../../store/authSlice';
import {
  getWalletBalance,
  getWalletTransactions,
  uploadWalletDocument,
  saveWalletUtrDetails,
  fetchWalletUtrDetails,
} from '../api/physicalGoldApi';
import PgLayout from '../components/PgLayout';
import PgLoader from '../components/PgLoader';
import { logger } from '../../utils/logger';

const C = {
  bg: pgTheme.colors.bg,
  card: pgTheme.colors.bg,
  gold: pgTheme.colors.primary,
  navy: pgTheme.colors.text,
  navyLight: pgTheme.colors.textMuted,
  green: pgTheme.colors.success,
  greenBg: pgTheme.colors.successTint,
  red: pgTheme.colors.danger,
  redBg: pgTheme.colors.dangerTint,
  border: pgTheme.colors.border,
  divider: pgTheme.colors.divider,
  textMuted: pgTheme.colors.textDisabled,
};

const FILTERS = ['ALL', 'CREDIT', 'DEBIT'];

const PgWalletScreen = ({ navigation }) => {
  const userId = useSelector(selectUserId);

  const [state, setState] = useState({
    balance: 0,
    transactions: [],
    isLoading: false,
    isRefreshing: false,
    error: null,
    filter: 'ALL',
    utrRequests: [],
  });
  const [utrModalOpen, setUtrModalOpen] = useState(false);
  const [utrAmount, setUtrAmount] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [utrDate, setUtrDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [utrComments, setUtrComments] = useState('');
  const [utrProof, setUtrProof] = useState(null);
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvt, (e) => {
      setKeyboardHeight(e?.endCoordinates?.height || 0);
    });
    const onHide = Keyboard.addListener(hideEvt, () => {
      setKeyboardHeight(0);
    });
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  const patch = useCallback(
    (partial) => setState((prev) => ({ ...prev, ...partial })),
    [],
  );

  const fetchWalletData = useCallback(async () => {
    if (!userId) return;

    patch({ isLoading: true, error: null });

    try {
      const [balRes, txRes, utrRes] = await Promise.all([
        getWalletBalance(userId),
        getWalletTransactions(userId),
        fetchWalletUtrDetails(userId).catch(() => []),
      ]);

      const txList = Array.isArray(txRes)
        ? txRes
        : Array.isArray(txRes?.content)
          ? txRes.content
          : Array.isArray(txRes?.transactions)
            ? txRes.transactions
            : Array.isArray(txRes?.data)
              ? txRes.data
              : [];
      const utrList = Array.isArray(utrRes)
        ? utrRes
        : Array.isArray(utrRes?.data)
          ? utrRes.data
          : Array.isArray(utrRes?.content)
            ? utrRes.content
            : [];

      patch({
        balance: balRes?.balance ?? balRes?.data?.balance ?? 0,
        transactions: txList,
        utrRequests: utrList,
      });
    } catch (err) {
      logger.error('[Wallet] Fetch failed:', err);
      patch({ error: err.message || 'Failed to load wallet' });
    } finally {
      patch({ isLoading: false, isRefreshing: false });
    }
  }, [userId, patch]);

  useEffect(() => {
    fetchWalletData();
  }, [userId]);

  const handleRefresh = () => {
    patch({ isRefreshing: true });
    fetchWalletData();
  };

  const handlePickUtrProof = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Please allow photo library access to upload your payment screenshot.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!res.canceled && res.assets?.[0]) {
      const asset = res.assets[0];
      setUtrProof({
        uri: asset.uri,
        name: asset.fileName || 'utr-receipt.jpg',
        type: asset.mimeType || 'image/jpeg',
      });
    }
  };

  const handleSubmitUtr = async () => {
    const amt = Number(utrAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid transaction amount.');
      return;
    }
    if (!utrNumber.trim()) {
      Alert.alert('UTR Required', 'Please enter the bank UTR / reference number.');
      return;
    }
    if (!utrProof?.uri) {
      Alert.alert('Receipt Required', 'Please attach the payment proof screenshot.');
      return;
    }
    setSubmittingUtr(true);
    try {
      const docRes = await uploadWalletDocument(userId, utrProof);
      const responseData = Array.isArray(docRes?.data) ? docRes.data[0] : docRes?.data;
      const documentId = Number(
        responseData?.documentId ?? docRes?.documentId ?? responseData?.id ?? docRes?.id,
      );
      if (!Number.isInteger(documentId) || documentId <= 0) {
        throw new Error('Document upload did not return a valid document ID.');
      }
      const dateStr = utrDate.trim() || new Date().toISOString().slice(0, 10);
      await saveWalletUtrDetails({
        userId: Number(userId),
        transactionAmount: amt,
        transactionDate: new Date(`${dateStr}T00:00:00`).toISOString(),
        documentId,
        utrNumber: utrNumber.trim(),
        comments: utrComments.trim() || undefined,
      });
      setUtrModalOpen(false);
      setUtrAmount('');
      setUtrNumber('');
      setUtrComments('');
      setUtrProof(null);
      Alert.alert('Request Submitted', 'Your wallet top-up request has been submitted for verification.');
      fetchWalletData();
    } catch (err) {
      Alert.alert('Submission Failed', err?.message || 'Unable to submit UTR details.');
    } finally {
      setSubmittingUtr(false);
    }
  };

  const formatINR = (amount) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  const getFilteredTransactions = () => {
    const list = Array.isArray(state.transactions) ? state.transactions : [];
    if (state.filter === 'ALL') return list;
    if (state.filter === 'CREDIT') return list.filter((tx) => tx.type === 'LOAD');
    if (state.filter === 'DEBIT') return list.filter((tx) => tx.type !== 'LOAD');
    return list;
  };

  const filteredTransactions = getFilteredTransactions();
  const renderHeader = () => (
    <>
      <View style={styles.balanceCard}>
        <View style={styles.balanceHeaderRow}>
          <View style={styles.balanceIconWrap}>
            <Ionicons name="wallet" size={16} color={pgTheme.colors.onPrimary} />
          </View>
          <Text accessibilityRole="header" style={styles.balanceLabel}>Available Balance</Text>
        </View>
        <Text style={styles.balanceValue}>
          {state.isLoading ? '—' : formatINR(state.balance)}
        </Text>
        <View style={styles.balanceFooterRow}>
          <Text style={styles.balanceFooterText}>OxyGold Secure Wallet</Text>
          <TouchableOpacity
            onPress={() => setUtrModalOpen(true)}
            style={styles.addFundsBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="add-circle-outline" size={15} color={pgTheme.colors.primary} />
            <Text style={styles.addFundsBtnText}>Add Funds (UTR)</Text>
          </TouchableOpacity>
        </View>
      </View>

      {state.utrRequests.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text accessibilityRole="header" style={styles.sectionLabel}>Top-Up Requests</Text>
            <Text style={styles.sectionCountText}>{state.utrRequests.length}</Text>
          </View>
          <View style={styles.utrListCard}>
            {state.utrRequests.slice(0, 5).map((req, idx) => (
              <View
                key={String(req.id || req.utrNumber || idx)}
                style={[styles.utrItemRow, idx < Math.min(state.utrRequests.length, 5) - 1 && styles.txRowDivider]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.txTitle}>UTR: {req.utrNumber || '—'}</Text>
                  <Text style={styles.txDate}>{req.transactionDate || formatDate(req.createdAt)}</Text>
                </View>
                <View style={styles.txRight}>
                  <Text style={styles.txAmount}>+{formatINR(req.transactionAmount || 0)}</Text>
                  <Text style={styles.txStatusText}>{req.status || 'PENDING'}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      <View accessibilityRole="tablist" style={styles.filterRow}>
        {FILTERS.map((filter) => {
          const active = state.filter === filter;
          return (
            <TouchableOpacity
              key={filter}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => patch({ filter })}
              style={[styles.filterChip, active && styles.filterChipActive]}
              activeOpacity={0.75}
            >
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                {filter}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text accessibilityRole="header" style={styles.sectionLabel}>Recent Activity</Text>
          <View style={styles.sectionCountRow}>
            <Ionicons name="time-outline" size={12} color={C.navyLight} />
            <Text style={styles.sectionCountText}>{filteredTransactions.length}</Text>
          </View>
        </View>
      </View>
    </>
  );

  return (
    <PgLayout title="My Wallet" showBack onBack={() => navigation.goBack()}>
      <FlatList
        style={styles.root}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        data={filteredTransactions}
        keyExtractor={(item) => item.transactionId?.toString()}
        refreshing={state.isRefreshing}
        onRefresh={handleRefresh}
        ListHeaderComponent={renderHeader()}
        ListEmptyComponent={state.isLoading && state.transactions.length === 0 ? (
          <PgLoader label="Loading transactions..." fullscreen={false} />
        ) : (
          <View style={styles.emptyBox}>
            <Ionicons name="time-outline" size={40} color={C.border} />
            <Text style={styles.emptyText}>No transactions found</Text>
          </View>
        )}
        ListFooterComponent={state.error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{state.error}</Text>
          </View>
        ) : null}
        renderItem={({ item, index }) => (
          <WalletTransaction
            transaction={item}
            first={index === 0}
            last={index === filteredTransactions.length - 1}
          />
        )}
      />

      <Modal
        visible={utrModalOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setUtrModalOpen(false)}
      >
        <View style={[styles.modalOverlay, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Funds via Bank UTR</Text>
              <TouchableOpacity onPress={() => setUtrModalOpen(false)}>
                <Ionicons name="close" size={22} color={C.navy} />
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
              <View>
                <Text style={styles.inputLabel}>Amount (₹) *</Text>
                <TextInput
                  style={styles.input}
                  value={utrAmount}
                  onChangeText={setUtrAmount}
                  keyboardType="numeric"
                  placeholder="e.g. 5000"
                  placeholderTextColor={C.textMuted}
                />
              </View>
              <View>
                <Text style={styles.inputLabel}>UTR / Reference Number *</Text>
                <TextInput
                  style={styles.input}
                  value={utrNumber}
                  onChangeText={setUtrNumber}
                  placeholder="Enter bank UTR number"
                  placeholderTextColor={C.textMuted}
                />
              </View>
              <View>
                <Text style={styles.inputLabel}>Transaction Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={utrDate}
                  onChangeText={setUtrDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={C.textMuted}
                />
              </View>
              <View>
                <Text style={styles.inputLabel}>Comments (Optional)</Text>
                <TextInput
                  style={styles.input}
                  value={utrComments}
                  onChangeText={setUtrComments}
                  placeholder="Any remarks"
                  placeholderTextColor={C.textMuted}
                />
              </View>
              <TouchableOpacity style={styles.uploadBtn} onPress={handlePickUtrProof}>
                <Ionicons name="cloud-upload-outline" size={18} color={C.gold} />
                <Text style={styles.uploadBtnText}>
                  {utrProof ? `Selected: ${utrProof.name}` : 'Upload Payment Screenshot *'}
                </Text>
              </TouchableOpacity>
              {utrProof?.uri && (
                <Image source={{ uri: utrProof.uri }} style={styles.proofThumb} resizeMode="cover" />
              )}
              <TouchableOpacity
                style={[styles.submitBtn, submittingUtr && { opacity: 0.65 }]}
                onPress={handleSubmitUtr}
                disabled={submittingUtr}
              >
                {submittingUtr ? (
                  <ActivityIndicator size="small" color={pgTheme.colors.onPrimary} />
                ) : (
                  <Text style={styles.submitBtnText}>Submit Top-Up Request</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </PgLayout>
  );
};

const WalletTransaction = React.memo(({ transaction, first, last }) => {
  const credit = transaction.type === 'LOAD';
  const statusColor = transaction.status === 'SUCCESS' ? C.green : pgTheme.colors.warning;
  return (
    <View style={[styles.txRow, first && styles.txFirst, last ? styles.txLast : styles.txRowDivider]}>
      <View style={styles.txLeft}>
        <View style={[styles.txIconWrap, credit ? styles.txIconWrapCredit : styles.txIconWrapDebit]}>
          <Ionicons
            name={credit ? 'arrow-up-outline' : 'arrow-down-outline'}
            size={18}
            color={credit ? C.green : C.red}
          />
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.txTitle}>{credit ? 'Added to Wallet' : 'Product Purchase'}</Text>
          <Text style={styles.txDate}>{formatDate(transaction.createdAt)}</Text>
        </View>
      </View>
      <View style={styles.txRight}>
        <Text style={[styles.txAmount, credit && styles.txAmountCredit]}>
          {credit ? '+' : '-'}{formatINR(transaction.amount)}
        </Text>
        <View style={styles.txStatusRow}>
          <View style={[styles.txStatusDot, { backgroundColor: statusColor }]} />
          <Text style={styles.txStatusText}>{transaction.status}</Text>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: pgTheme.colors.background },
  scroll: { paddingBottom: pgTheme.space.xxl },

  // ── Balance Card ──
  balanceCard: {
    marginHorizontal: pgTheme.space.lg,
    marginTop: pgTheme.space.lg,
    backgroundColor: pgTheme.colors.chrome,
    borderWidth: 1,
    borderColor: pgTheme.colors.brandGold,
    borderRadius: 20,
    padding: 20,
  },
  balanceHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: pgTheme.space.sm, marginBottom: pgTheme.space.lg },
  balanceIconWrap: {
    width: 30,
    height: 30,
    borderRadius: pgTheme.radius.sm,
    backgroundColor: pgTheme.colors.onDarkWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceLabel: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: '700',
    color: pgTheme.colors.onDarkText,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  balanceValue: {
    fontSize: pgTheme.type.heroLarge.fontSize,
    fontWeight: '700',
    color: pgTheme.colors.onPrimary,
    letterSpacing: -0.5,
  },
  balanceFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: pgTheme.colors.onDarkWash,
  },
  balanceFooterText: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: '600',
    color: pgTheme.colors.onDarkText,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  balanceCheckBadge: {
    width: 24,
    height: 24,
    borderRadius: pgTheme.radius.md,
    backgroundColor: pgTheme.colors.successTint,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Filter Tabs ──
  filterRow: { flexDirection: 'row', gap: pgTheme.space.sm, marginHorizontal: pgTheme.space.lg, marginTop: 20 },
  filterChip: {
    flex: 1,
    borderRadius: pgTheme.radius.md,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
  },
  filterChipActive: { backgroundColor: C.gold, borderColor: C.gold },
  filterChipText: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: '700',
    color: C.navyLight,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  filterChipTextActive: { color: pgTheme.colors.onPrimary },

  // ── Section ──
  section: { marginHorizontal: pgTheme.space.lg, marginTop: 22 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: pgTheme.space.md,
    paddingHorizontal: 2,
  },
  sectionLabel: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: '700',
    color: C.navyLight,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  sectionCountRow: { flexDirection: 'row', alignItems: 'center', gap: pgTheme.space.xs },
  sectionCountText: { fontSize: pgTheme.type.caption.fontSize, fontWeight: '700', color: C.textMuted },

  stateBox: {
    borderRadius: pgTheme.radius.lg,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    marginHorizontal: pgTheme.layout.gutter,
    borderRadius: pgTheme.radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: C.border,
    backgroundColor: C.card,
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    marginTop: 10,
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: '600',
    color: C.textMuted,
  },

  // ── Transaction List ──
  txFirst: { borderTopLeftRadius: pgTheme.radius.md, borderTopRightRadius: pgTheme.radius.md },
  txLast: { borderBottomLeftRadius: pgTheme.radius.md, borderBottomRightRadius: pgTheme.radius.md },
  txRow: {
    backgroundColor: pgTheme.colors.bg,
    marginHorizontal: pgTheme.layout.gutter,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: pgTheme.space.md,
  },
  txRowDivider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  txLeft: { flexDirection: 'row', alignItems: 'center', gap: pgTheme.space.md, flex: 1 },
  txIconWrap: {
    width: 40,
    height: 40,
    borderRadius: pgTheme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txIconWrapCredit: { backgroundColor: C.greenBg },
  txIconWrapDebit: { backgroundColor: C.redBg },
  txTitle: { fontSize: pgTheme.type.body.fontSize, fontWeight: '600', color: C.navy },
  txDate: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: '600',
    color: C.textMuted,
    marginTop: 2,
    textTransform: 'uppercase',
  },
  txRight: { alignItems: 'flex-end' },
  txAmount: { fontSize: pgTheme.type.label.fontSize, fontWeight: '700', color: C.navy, letterSpacing: -0.2 },
  txAmountCredit: { color: C.green },
  txStatusRow: { flexDirection: 'row', alignItems: 'center', gap: pgTheme.space.xs, marginTop: 3 },
  txStatusDot: { width: 5, height: 5, borderRadius: 3 },
  txStatusText: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: '700',
    color: C.textMuted,
    letterSpacing: 0.4,
  },

  // ── Error ──
  errorBox: {
    marginHorizontal: pgTheme.layout.gutter,
    marginTop: pgTheme.space.lg,
    backgroundColor: C.redBg,
    borderRadius: pgTheme.radius.md,
    padding: pgTheme.space.md,
    borderWidth: 1,
    borderColor: pgTheme.colors.dangerTint,
  },
  errorText: { fontSize: pgTheme.type.small.fontSize, fontWeight: '600', color: C.red },
  addFundsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: pgTheme.colors.champagne,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: pgTheme.radius.sm,
  },
  addFundsBtnText: { fontSize: 12, fontWeight: '700', color: pgTheme.colors.primary },
  utrListCard: {
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderColor: C.border,
  },
  utrItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: pgTheme.colors.overlay,
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: pgTheme.colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: pgTheme.space.lg,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: C.navy },
  inputLabel: { fontSize: 12, fontWeight: '600', color: C.navyLight, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: pgTheme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: C.navy,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.gold,
    backgroundColor: pgTheme.colors.primaryTint,
  },
  uploadBtnText: { fontSize: 13, fontWeight: '600', color: C.gold },
  proofThumb: { width: '100%', height: 140, borderRadius: pgTheme.radius.md },
  submitBtn: {
    backgroundColor: pgTheme.colors.primary,
    borderRadius: pgTheme.radius.md,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  submitBtnText: { fontSize: 14, fontWeight: '700', color: pgTheme.colors.onPrimary },
});

export default PgWalletScreen;
