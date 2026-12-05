import * as pgTheme from "../theme";
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import { useSelector } from 'react-redux';
import { Ionicons } from '@expo/vector-icons';
import { selectUserId } from '../../store/authSlice';
import { getWalletBalance, getWalletTransactions } from '../api/physicalGoldApi';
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
  });

  const patch = useCallback(
    (partial) => setState((prev) => ({ ...prev, ...partial })),
    [],
  );

  const fetchWalletData = useCallback(async () => {
    if (!userId) return;

    patch({ isLoading: true, error: null });

    try {
      const [balRes, txRes] = await Promise.all([
        getWalletBalance(userId),
        getWalletTransactions(userId),
      ]);

      patch({
        balance: balRes?.balance || 0,
        transactions: txRes || [],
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
    if (state.filter === 'ALL') return state.transactions;
    if (state.filter === 'CREDIT') return state.transactions.filter((tx) => tx.type === 'LOAD');
    if (state.filter === 'DEBIT') return state.transactions.filter((tx) => tx.type !== 'LOAD');
    return state.transactions;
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
          {state.isLoading ? '???' : formatINR(state.balance)}
        </Text>
        <View style={styles.balanceFooterRow}>
          <Text style={styles.balanceFooterText}>OxyGold Secure Wallet</Text>
          <View style={styles.balanceCheckBadge}>
            <Ionicons name="checkmark" size={14} color={C.green} />
          </View>
        </View>
      </View>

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
          {credit ? '+' : '?'}{formatINR(transaction.amount)}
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
});

export default PgWalletScreen;
