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
import { selectCartCount, selectWishlistCount, setCartCount, setWishlistCount } from "../../store/cartSlice";
import { getCart, getWishlist } from "../api/physicalGoldApi";
import { PG_HEADER_GRADIENT } from "../constants/physicalGoldColors";
import { colors as themeColors } from "../theme";

const HEADER_COLORS = {
  primary: "#FFFFFF",
  text: themeColors.text,
  textSecondary: themeColors.textMuted,
};

// ─── HEADER ─────────────────────────────────────────
const PgHeader = ({ title, showBack, onBack, hideLogo, hideCart, cartCount = 0, onCartPress, onSearchPress, headerBg, headerDark = true, headerGradient = headerBg ? undefined : PG_HEADER_GRADIENT, compactHeader }) => {
  const insets = useSafeAreaInsets();
  const bg = headerGradient?.[0] || headerBg || HEADER_COLORS.primary;
  const fg = headerDark ? "#FFFFFF" : HEADER_COLORS.text;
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
            borderBottomWidth: tinted ? 0 : 1,
            borderBottomColor: headerDark ? "rgba(255,255,255,0.12)" : themeColors.border,
          },
        ]}
      >
        <View style={[h.inner, compactHeader && h.compactInner]}>
          {/* LEFT — logo sits here now, not centered, when there's no back
              button. A left-aligned logo next to the actions on the right
              is the standard, professional header layout. */}
          {showBack ? (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" style={h.iconBtn} onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="arrow-back" size={22} color={fg} />
            </TouchableOpacity>
          ) : !hideLogo ? (
            <Image
              source={require("../../../assets/logo-header.png")}
              style={h.logoImg}
              resizeMode="contain"
            />
          ) : (
            <View style={h.iconBtn} />
          )}

          {/* CENTER */}
          {showBack && (
            <Text style={[h.title, { color: fg }]} numberOfLines={1}>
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
              android_ripple={{ color: "rgba(255,255,255,0.14)" }}
              style={({ pressed }) => [h.searchBtn, pressed && h.searchBtnPressed]}
            >
              <Ionicons name="search-outline" size={23} color={fg} />
            </Pressable>
          ) : hideCart ? (
            !compactHeader && <View style={h.iconBtn} />
          ) : (
            <TouchableOpacity style={h.iconBtn} onPress={onCartPress} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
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
    <View accessibilityRole="tablist" style={[b.bar, { paddingBottom: insets.bottom + 4 }]}>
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
            android_ripple={{ color: themeColors.primaryTint }}
            style={({ pressed }) => [b.tab, pressed && b.tabPressed]}
            onPress={() => onTabPress(tab.name)}
          >
            <View style={[b.tabContent, active && b.tabContentActive]}>
              <Ionicons
                name={active ? tab.icon : `${tab.icon}-outline`}
                size={22}
                color={active ? themeColors.primary : themeColors.textMuted}
              />

              {count > 0 && (
                <View style={b.badge}>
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
const PgHeaderConnected = ({ title, showBack, onBack, hideLogo, hideCart, onSearchPress, headerBg, headerDark, headerGradient, compactHeader }) => {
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
  contentBg, // optional: colour behind the screen content (Home uses violet)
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
      />

      <View style={[l.content, contentBg && { backgroundColor: contentBg }]}>{children}</View>

      {!hideBottomBar && <PgBottomBarConnected />}
    </View>
  );
};

export default PgLayout;

// ─── STYLES ─────────────────────────────────────────
const h = StyleSheet.create({
  header: {
    backgroundColor: HEADER_COLORS.primary,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: themeColors.border,
  },
  inner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingTop: 8,
  },
  compactHeader: { paddingBottom: 0 },
  compactInner: { paddingHorizontal: 16, paddingTop: 4, minHeight: 30 },
  iconBtn: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  searchBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  searchBtnPressed: { backgroundColor: "rgba(255,255,255,0.12)" },
  cartBadge: {
    position: "absolute",
    top: -5,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: themeColors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  cartBadgeOnDark: { backgroundColor: themeColors.offerBg },
  cartBadgeText: { color: "#fff", fontSize: 9, fontWeight: "600" },
  cartBadgeTextOnDark: { color: themeColors.offer },
  logoImg: { width: 132, height: 22 },
  title: {
    flex: 1,
    textAlign: "center",
    color: HEADER_COLORS.text,
    fontWeight: "500",
    fontSize: 16,
    letterSpacing: -0.2,
  },
});

const b = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: themeColors.footerBg,
    paddingHorizontal: 8,
    paddingTop: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: themeColors.border,
  },
  tab: {
    flex: 1,
    minHeight: 53,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 2,
    gap: 3,
    borderRadius: 12,
    overflow: "hidden",
  },
  tabPressed: { backgroundColor: themeColors.primaryTint },
  tabContent: { width: 53, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  tabContentActive: { backgroundColor: themeColors.primaryTint },
  badge: {
    position: "absolute",
    top: -2,
    right: 0,
    backgroundColor: themeColors.primary,
    borderRadius: 10,
    paddingHorizontal: 5,
  },
  badgeText: { color: "#fff", fontSize: 10 },
  label: { fontSize: 11, fontWeight: "500", color: themeColors.textMuted },
  labelActive: { color: themeColors.text, fontWeight: "700" },
});

const l = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  // White by default for every screen — Home paints its own cream/tinted
  // background over this via its own ScrollView content container, so it's
  // unaffected; every other screen now gets a plain white body instead.
  content: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
});
