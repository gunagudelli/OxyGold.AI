import React, { memo, useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { colors, radius, space } from "../theme";

// Lightweight skeleton placeholders for first loads (Orders, Cart, Wishlist).
// - One soft opacity pulse for the whole group (native driver: no JS per frame).
// - Shown only after a short delay, so a fast load never flashes a skeleton.
// - Shapes mirror the real rows, so nothing jumps when the data arrives.

const SHOW_AFTER_MS = 150;
const FILL = "#EEEAE2"; // warm grey, visible on white without looking heavy

function usePulse() {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.55, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return v;
}

function useDelayed() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), SHOW_AFTER_MS);
    return () => clearTimeout(t);
  }, []);
  return show;
}

export const Bone = memo(function Bone({ w = "100%", h = 12, r = 6, style }) {
  return <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: FILL }, style]} />;
});

function Group({ children, label, style }) {
  const show = useDelayed();
  const opacity = usePulse();
  return (
    <View style={[styles.fill, style]} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }}>
      {show ? <Animated.View style={{ opacity }}>{children}</Animated.View> : null}
    </View>
  );
}

// My Orders: order cards (number + date, status pill, product row, total).
export const OrdersSkeleton = memo(function OrdersSkeleton({ count = 4 }) {
  return (
    <Group label="Loading orders" style={styles.pad}>
      <View style={styles.chips}>
        {[64, 84, 76, 70].map((w, i) => <Bone key={i} w={w} h={34} r={17} />)}
      </View>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.col}>
              <Bone w={120} h={13} />
              <Bone w={90} h={10} style={styles.mt6} />
            </View>
            <Bone w={72} h={22} r={11} />
          </View>
          <View style={[styles.row, styles.mt12]}>
            <Bone w={58} h={58} r={radius.md} />
            <View style={styles.col}>
              <Bone w="85%" h={12} />
              <Bone w="45%" h={10} style={styles.mt6} />
              <Bone w={70} h={13} style={styles.mt8} />
            </View>
          </View>
        </View>
      ))}
    </Group>
  );
});

// Cart: heading + item rows (image, name, weight, stepper, price).
export const CartSkeleton = memo(function CartSkeleton({ count = 3 }) {
  return (
    <Group label="Loading cart" style={styles.pad}>
      <View style={[styles.row, styles.mb12]}>
        <Bone w={110} h={18} />
        <Bone w={26} h={18} r={9} />
      </View>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.card, styles.row]}>
          <Bone w={76} h={76} r={radius.md} />
          <View style={styles.col}>
            <Bone w="90%" h={12} />
            <Bone w="55%" h={12} style={styles.mt6} />
            <Bone w="35%" h={10} style={styles.mt8} />
            <View style={[styles.rowBetween, styles.mt12]}>
              <Bone w={96} h={32} r={radius.md} />
              <Bone w={64} h={14} />
            </View>
          </View>
        </View>
      ))}
      <View style={[styles.card, styles.mt4]}>
        <Bone w={100} h={14} />
        {[0, 1, 2].map((k) => (
          <View key={k} style={[styles.rowBetween, styles.mt12]}>
            <Bone w="40%" h={11} />
            <Bone w={60} h={11} />
          </View>
        ))}
      </View>
    </Group>
  );
});

// Wishlist: two-column product cards.
export const WishlistSkeleton = memo(function WishlistSkeleton({ count = 4 }) {
  return (
    <Group label="Loading wishlist" style={styles.pad}>
      <View style={[styles.row, styles.mb12]}>
        <Bone w={120} h={18} />
        <Bone w={26} h={18} r={9} />
      </View>
      <View style={styles.grid}>
        {Array.from({ length: count }).map((_, i) => (
          <View key={i} style={styles.gridCell}>
            <View style={styles.tile}>
              <Bone w="100%" h={130} r={0} />
              <View style={styles.tileBody}>
                <Bone w="85%" h={11} />
                <Bone w="60%" h={11} style={styles.mt6} />
                <Bone w="45%" h={14} style={styles.mt12} />
                <View style={[styles.row, styles.mt12]}>
                  <Bone w="47%" h={36} r={radius.md} />
                  <Bone w="47%" h={36} r={radius.md} />
                </View>
              </View>
            </View>
          </View>
        ))}
      </View>
    </Group>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  pad: { paddingHorizontal: space.lg, paddingTop: space.md },
  chips: { flexDirection: "row", gap: space.sm, marginBottom: 14 },
  card: {
    backgroundColor: colors.bg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    marginBottom: space.md,
    gap: space.md,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  col: { flex: 1, minWidth: 0 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 },
  gridCell: { width: "50%", paddingHorizontal: 5, paddingBottom: 12 },
  tile: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden", backgroundColor: colors.bg },
  tileBody: { padding: space.md },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mb12: { marginBottom: 12 },
});
