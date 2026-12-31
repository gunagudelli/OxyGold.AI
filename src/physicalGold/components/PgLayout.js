import * as pgTheme from "../theme";
import React from "react";
import {
  View,
  Text,
  Image,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSelector, useDispatch } from "react-redux";
import { useFocusEffect, useNavigationState, useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { selectUserId } from "../../store/authSlice";
import NewYearHeaderVideo from "./NewYearHeader";
import { selectCartCount, selectWishlistCount, setCartCount, setWishlistCount } from "../../store/cartSlice";
import { getCart, getWishlist } from "../api/physicalGoldApi";

const HEADER_COLORS = {
  primary: pgTheme.colors.bg,
  text: pgTheme.colors.text,
  textSecondary: pgTheme.colors.textMuted,
};

// ─── HEADER ─────────────────────────────────────────
const PgHeader = ({ title, showBack, onBack, hideLogo, hideCart, cartCount = 0, onCartPress, onSearchPress, headerBg, headerDark = true, headerGradient, compactHeader, headerVideo = false }) => {
  const insets = useSafeAreaInsets();
  const bg = headerGradient?.[0] || headerBg || pgTheme.colors.chromeSoft; // same soft brown as Home
  const fg = headerDark ? pgTheme.colors.bg : HEADER_COLORS.text;
  const tinted = !!(headerGradient || headerBg);
  const Wrap = headerGradient ? LinearGradient : View;
  const wrapProps = headerGradient
    ? { colors: headerGradient, start: { x: 0, y: 0 }, end: { x: 0, y: 1 } }
    : { style: { backgroundColor: bg } };

  return (
    <Wrap {...wrapProps}>
      <StatusBar
        backgroundColor={bg}
        barStyle={headerDark ? "light-content" : "dark-content"}
        translucent={false}
      />

      <View
        style={[
          h.header,
          compactHeader && h.compactHeader,
          {
            paddingTop: insets.top,
            backgroundColor: headerGradient ? "transparent" : bg,
            // A tinted header flows straight into the screen's own band, so
            // it drops the divider line.
            borderBottomWidth: tinted ? 0 : StyleSheet.hairlineWidth,
            borderBottomColor: headerDark ? pgTheme.colors.metallicGold : pgTheme.colors.border,
          },
        ]}
      >
        {/* Seasonal video header (Home): fills the normal header (status bar + bar), behind the search icon. */}
        {headerVideo ? <NewYearHeaderVideo /> : null}
        <View style={[h.inner, compactHeader && h.compactInner]}>
          {/* LEFT — logo sits here now, not centered, when there's no back
              button. A left-aligned logo next to the actions on the right
              is the standard, professional header layout. */}
          {showBack ? (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" style={h.iconBtn} onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="arrow-back" size={22} color={fg} />
            </TouchableOpacity>
          ) : !hideLogo && !headerVideo ? (
            <Image
              accessibilityLabel="OXYGOLD.AI"
              accessible
              source={require("../../../assets/logo-header.png")}
              style={h.logoImg}
              resizeMode="contain"
            />
          ) : (
            <View style={h.iconBtn} />
          )}

          {/* CENTER */}
          {showBack && (
            <Text accessibilityRole="header" style={[h.title, { color: fg }]} numberOfLines={1}>
              {title}
            </Text>
          )}

          {/* RIGHT — cart is reachable from every shopping-related screen;
              hidden on purely informational pages (Legal, Terms, etc.) via
              hideCart, where it's just noise, not a real action. */}
          {onSearchPress ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Search products"
              onPress={onSearchPress}
              android_ripple={{ color: pgTheme.colors.onDarkWash }}
              style={({ pressed }) => [h.searchBtn, pressed && h.searchBtnPressed]}
            >
              <View style={compactHeader && h.compactSearchIcon}>
                <Ionicons name="search-outline" size={compactHeader ? 21 : 23} color={fg} />
              </View>
            </Pressable>
          ) : hideCart ? (
            !compactHeader && <View style={h.iconBtn} />
          ) : (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={cartCount ? `Cart, ${cartCount} items` : "Cart"} style={h.iconBtn} onPress={onCartPress} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <View>
                <Ionicons name="cart-outline" size={23} color={fg} />
                {cartCount > 0 && (
                  <View style={[h.cartBadge, headerDark && h.cartBadgeOnDark]}>
                    <Text style={[h.cartBadgeText, headerDark && h.cartBadgeTextOnDark]}>{cartCount > 99 ? "99+" : cartCount}</Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Wrap>
  );
};

// ─── BOTTOM BAR ─────────────────────────────────────
const TABS = [
  { name: "PgHome", label: "Home", icon: "home" },
  { name: "PgWishlist", label: "Wishlist", icon: "heart" },
  { name: "PgCart", label: "Cart", icon: "cart" },
  { name: "PgProfile", label: "Profile", icon: "person" },
];
const TAB_NAMES = new Set(TABS.map(({ name }) => name));

const PgBottomBar = ({ activeTab, onTabPress, wishlistCount = 0, cartCount = 0 }) => {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        b.dock,
        {
          paddingBottom: insets.bottom + pgTheme.space.sm,
          paddingLeft: insets.left + pgTheme.space.md,
          paddingRight: insets.right + pgTheme.space.md,
        },
      ]}
    >
      <View accessibilityRole="tablist" style={b.bar}>
        {TABS.map((tab) => {
          const active = activeTab === tab.name;
          const count =
            tab.name === "PgWishlist" ? wishlistCount : tab.name === "PgCart" ? cartCount : 0;

          return (
            <Pressable
              key={tab.name}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={count > 0 ? `${tab.label}, ${count} items` : tab.label}
              style={({ pressed }) => [b.tab, active && b.tabActive, pressed && b.tabPressed]}
              onPress={() => onTabPress(tab.name)}
            >
              <View style={b.tabContent}>
                <Ionicons
                  name={active ? tab.icon : `${tab.icon}-outline`}
                  size={22}
                  color={active ? pgTheme.colors.checkoutCta : pgTheme.colors.textMuted}
                  importantForAccessibility="no"
                />

                {count > 0 && (
                  <View style={[b.badge, active && b.badgeActive]}>
                    <Text style={b.badgeText}>
                      {count > 99 ? "99+" : count}
                    </Text>
                  </View>
                )}
              </View>

              <Text numberOfLines={1} style={[b.label, active && b.labelActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

// ─── CONNECTED BAR ──────────────────────────────────
const PgBottomBarConnected = () => {
  const navigation = useNavigation();
  const { name: routeName } = useRoute();
  const activeTab = useNavigationState((state) => {
    for (let index = state.index; index >= 0; index -= 1) {
      const name = state.routes[index]?.name;
      if (TAB_NAMES.has(name)) return name;
    }
    return "PgHome";
  });
  const userId = useSelector(selectUserId);
  const dispatch = useDispatch();
  const wishlistCount = useSelector(selectWishlistCount);
  const cartCount = useSelector(selectCartCount);

  useFocusEffect(React.useCallback(() => {
    if (!userId) return;
    let active = true;
    if (routeName !== "PgCart") {
      getCart(userId).then((data) => {
        if (active) dispatch(setCartCount(data?.totalItemsInCart ?? data?.itemsInCart?.length ?? 0));
      }).catch(() => {});
    }
    if (routeName !== "PgWishlist") {
      getWishlist(userId).then((items) => {
        if (active) dispatch(setWishlistCount(items?.length || 0));
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [routeName, userId, dispatch]));

  return (
    <PgBottomBar
      activeTab={activeTab}
      onTabPress={(name) => { if (name !== routeName) navigation.navigate(name); }}
      wishlistCount={wishlistCount}
      cartCount={cartCount}
    />
  );
};

// ─── HEADER, CONNECTED ────────────────────────────────
const PgHeaderConnected = ({ title, showBack, onBack, hideLogo, hideCart, onSearchPress, headerBg, headerDark, headerGradient, compactHeader, headerVideo }) => {
  const navigation = useNavigation();
  const cartCount = useSelector(selectCartCount);

  return (
    <PgHeader
      title={title}
      showBack={showBack}
      onBack={onBack}
      hideLogo={hideLogo}
      hideCart={hideCart}
      cartCount={cartCount}
      onCartPress={() => navigation.navigate("PgCart")}
      onSearchPress={onSearchPress}
      headerBg={headerBg}
      headerDark={headerDark}
      headerGradient={headerGradient}
      compactHeader={compactHeader}
      headerVideo={headerVideo}
    />
  );
};

// ─── LAYOUT ─────────────────────────────────────────
const PgLayout = ({
  children,
  title,
  showBack,
  onBack,
  hideBottomBar = false,
  hideLogo = false,
  hideCart = false,
  onSearchPress,
  headerBg,
  headerDark,
  headerGradient,
  compactHeader = false,
  contentBg,
  paper = true, // light cream page colour; false: the screen draws its own background (Home)
  headerVideo = false, // seasonal video header (Home)
}) => {
  return (
    <View style={l.root}>
      <PgHeaderConnected
        title={title}
        showBack={showBack}
        onBack={onBack}
        hideLogo={hideLogo}
        hideCart={hideCart}
        onSearchPress={onSearchPress}
        headerBg={headerBg}
        headerDark={headerDark}
        headerGradient={headerGradient}
        compactHeader={compactHeader}
        headerVideo={headerVideo}
      />

      <View style={[l.content, paper && l.contentPaper, contentBg && { backgroundColor: contentBg }]}>
        {children}
      </View>

      {!hideBottomBar && <PgBottomBarConnected />}
    </View>
  );
};

export default PgLayout;

// ─── STYLES ─────────────────────────────────────────
const h = StyleSheet.create({
  header: {
    backgroundColor: HEADER_COLORS.primary,
    paddingBottom: 0,
    borderBottomWidth: 1,
    borderBottomColor: pgTheme.colors.border,
  },
  inner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: pgTheme.layout.gutter,
    paddingTop: 0,
    alignSelf: "center",
    width: "100%",
    maxWidth: pgTheme.layout.contentMaxWidth,
  },
  compactHeader: { paddingBottom: 0 },
  compactInner: { paddingStart: pgTheme.layout.gutter, paddingEnd: pgTheme.space.sm, minHeight: 52 },
  compactSearchIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.onDarkBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtn: {
    width: pgTheme.layout.touchTarget,
    height: pgTheme.layout.touchTarget,
    justifyContent: "center",
    alignItems: "center",
  },
  searchBtn: { width: pgTheme.layout.touchTarget, height: pgTheme.layout.touchTarget, borderRadius: 22, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  searchBtnPressed: { backgroundColor: pgTheme.colors.onDarkWash },
  cartBadge: {
    position: "absolute",
    top: -5,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: pgTheme.radius.sm,
    paddingHorizontal: 3,
    backgroundColor: pgTheme.colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  cartBadgeOnDark: { backgroundColor: pgTheme.colors.offerBg },
  cartBadgeText: { color: pgTheme.colors.onPrimary, fontSize: pgTheme.type.caption.fontSize, fontWeight: "600" },
  cartBadgeTextOnDark: { color: pgTheme.colors.offer },
  logoImg: { width: 132, height: 24 },
  title: {
    flex: 1,
    textAlign: "center",
    color: HEADER_COLORS.text,
    fontWeight: "700",
    fontSize: pgTheme.type.title.fontSize,
    letterSpacing: -0.2,
  },
});

const b = StyleSheet.create({
  dock: { paddingTop: pgTheme.space.xs },
  bar: {
    flexDirection: "row",
    width: "100%",
    maxWidth: 500,
    alignSelf: "center",
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.lg + pgTheme.space.sm,
    padding: pgTheme.space.xs,
    gap: pgTheme.space.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.cardBorder,
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  tab: {
    flex: 1,
    minHeight: pgTheme.layout.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 3,
    paddingHorizontal: 2,
    gap: 1,
    borderRadius: pgTheme.radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "transparent",
  },
  // Active tab: a flat light-maroon pill, maroon icon + label (matches the buy buttons).
  tabActive: { backgroundColor: pgTheme.colors.maroonTint },
  tabPressed: { opacity: 0.75 },
  tabContent: { width: 48, maxWidth: "95%", minHeight: 23, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 17,
    minHeight: 17,
    borderRadius: pgTheme.radius.pill,
    backgroundColor: pgTheme.colors.checkoutCta, // maroon, like the buy buttons
    borderWidth: 1.5,
    borderColor: pgTheme.colors.bg,
    paddingHorizontal: 3,
    justifyContent: "center",
    alignItems: "center",
  },
  badgeActive: { borderColor: pgTheme.colors.maroonTint },
  badgeText: { color: pgTheme.colors.onPrimary, fontSize: 10, fontWeight: "700", fontVariant: ["tabular-nums"] },
  label: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "500", color: pgTheme.colors.textMuted },
  labelActive: { color: pgTheme.colors.checkoutCta, fontWeight: "700" },
});

const l = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: pgTheme.colors.background,
  },
  content: {
    flex: 1,
    width: "100%",
    maxWidth: pgTheme.layout.contentMaxWidth,
    alignSelf: "center",
    backgroundColor: pgTheme.colors.background,
  },
  contentPaper: { backgroundColor: pgTheme.colors.appBg }, // very light cream page colour; cards stay white
});
