import React from 'react';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { colors } from '../physicalGold/theme';
import AppLiveDrawWatcher from '../physicalGold/components/campaigns/AppLiveDrawWatcher';
import AppUpdateWatcher from '../components/AppUpdateWatcher';
import { setCurrentRoute } from '../physicalGold/components/campaigns/liveDrawRegistry';

// ── Physical Gold ─────────────────────────────────────────────────────────────
import SplashScreen            from '../screens/SplashScreen';
import PgHomeScreen            from '../physicalGold/screens/PgHomeScreen';
import PgProductDetailsScreen  from '../physicalGold/screens/PgProductDetailsScreen';
import PgCartScreen            from '../physicalGold/screens/PgCartScreen';
import PgAddressScreen         from '../physicalGold/screens/PgAddressScreen';
import PgOrdersScreen          from '../physicalGold/screens/PgOrdersScreen';
import PgProfileScreen         from '../physicalGold/screens/PgProfileScreen';
import PgPaymentStatusScreen   from '../physicalGold/screens/PgPaymentStatusScreen';
import PgPaymentMethodScreen   from '../physicalGold/screens/PgPaymentMethodScreen';
import PgCheckoutScreen        from '../physicalGold/screens/PgCheckoutScreen';
import PgPaymentHandlerScreen  from '../physicalGold/screens/PgPaymentHandlerScreen';
import PgInvoiceViewerScreen   from '../physicalGold/screens/PgInvoiceViewerScreen';
import PgInvoiceDetailsScreen, { PgOrderDetailsScreen } from '../physicalGold/screens/PgInvoiceDetailsScreen';
import PgWishlistScreen        from '../physicalGold/screens/PgWishlistScreen';
import PgTermsScreen           from '../physicalGold/screens/PgTermsScreen';
import PgSearchScreen          from '../physicalGold/screens/PgSearchScreen';
import PgWalletScreen          from '../physicalGold/screens/PgWalletScreen';
import PgAllRatesScreen        from '../physicalGold/screens/PgAllRatesScreen';
import PgPrivacyPolicyScreen        from '../physicalGold/screens/PgPrivacyPolicyScreen';
import PgShippingPolicyScreen       from '../physicalGold/screens/PgShippingPolicyScreen';
import PgReturnRefundPolicyScreen   from '../physicalGold/screens/PgReturnRefundPolicyScreen';
import PgFAQScreen                  from '../physicalGold/screens/PgFAQScreen';
import PgCookiePolicyScreen         from '../physicalGold/screens/PgCookiePolicyScreen';
import PgCancellationPolicyScreen   from '../physicalGold/screens/PgCancellationPolicyScreen';
import PgLegalScreen                from '../physicalGold/screens/PgLegalScreen';
import PgSupportScreen              from '../physicalGold/screens/PgSupportScreen';
import PgAboutScreen                from '../physicalGold/screens/PgAboutScreen';
import PgCampaignsScreen            from '../physicalGold/screens/PgCampaignsScreen';
import PgRewardsScreen              from '../physicalGold/screens/PgRewardsScreen';

const Stack = createNativeStackNavigator();
const SCREEN = { headerShown: false, contentStyle: { backgroundColor: colors.background } };
const TAB_SCREEN = { animation: 'none' };
const NAVIGATION_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.bg,
    text: colors.text,
    border: colors.border,
  },
};

/**
 * @param {{ navigationRef: React.RefObject }} props
 * navigationRef is forwarded from App.js so apiClient can reset the stack on session expiry.
 * 
 * NOTE: No screen receives accessToken or userId via initialParams.
 * All screens must read auth state via: useSelector(selectAccessToken) / useSelector(selectUserId)
 * 
 * AUTO-LOGIN: App always starts at Splash screen, which checks accessToken and navigates accordingly
 */
const AppNavigator = ({ navigationRef }) => {
  // Current screen, for the app-wide Live Draw (held during checkout/payment).
  const trackRoute = React.useCallback(() => {
    setCurrentRoute(navigationRef?.current?.getCurrentRoute?.()?.name ?? null);
  }, [navigationRef]);
  return (
    <NavigationContainer ref={navigationRef} theme={NAVIGATION_THEME} onReady={trackRoute} onStateChange={trackRoute}>
      <Stack.Navigator initialRouteName="Splash" screenOptions={SCREEN}>

        {/* ── SPLASH ── */}
        <Stack.Screen name="Splash" component={SplashScreen} />

        <Stack.Screen name="PgHome"           component={PgHomeScreen} options={TAB_SCREEN} />
        {/* A category's products — same screen component as Home, opened with
            { category } so it gets its own back/swipe-back. */}
        <Stack.Screen name="PgCategory"       component={PgHomeScreen} />
        <Stack.Screen name="PgProductDetails" component={PgProductDetailsScreen} />
        <Stack.Screen name="PgCart"           component={PgCartScreen} options={TAB_SCREEN} />
        <Stack.Screen name="PgAddress"        component={PgAddressScreen} />
        <Stack.Screen name="PgOrders"         component={PgOrdersScreen} />
        <Stack.Screen name="PgOrderDetails"   component={PgOrderDetailsScreen} />
        <Stack.Screen name="PgProfile"        component={PgProfileScreen} options={TAB_SCREEN} />
        <Stack.Screen name="PgWallet"         component={PgWalletScreen} />
        <Stack.Screen name="PgPaymentMethod"  component={PgPaymentMethodScreen} />
        <Stack.Screen name="PgCheckout"       component={PgCheckoutScreen} />
        <Stack.Screen name="PgPaymentHandler" component={PgPaymentHandlerScreen} options={{ gestureEnabled: false }} />
        <Stack.Screen name="PgPaymentStatus"   component={PgPaymentStatusScreen} options={{ gestureEnabled: false }} />
        <Stack.Screen name="PgInvoiceViewer"   component={PgInvoiceViewerScreen} />
        <Stack.Screen name="PgInvoiceDetails"  component={PgInvoiceDetailsScreen} />
        <Stack.Screen name="PgWishlist"        component={PgWishlistScreen} options={TAB_SCREEN} />
        <Stack.Screen name="PgTerms"           component={PgTermsScreen} />
        <Stack.Screen name="PgSearch"          component={PgSearchScreen} />
        <Stack.Screen name="PgAllRates"        component={PgAllRatesScreen} />
        <Stack.Screen name="PgPrivacyPolicy"      component={PgPrivacyPolicyScreen} />
        <Stack.Screen name="PgShippingPolicy"     component={PgShippingPolicyScreen} />
        <Stack.Screen name="PgReturnRefundPolicy" component={PgReturnRefundPolicyScreen} />
        <Stack.Screen name="PgFAQ"                component={PgFAQScreen} />
        <Stack.Screen name="PgCookiePolicy"       component={PgCookiePolicyScreen} />
        <Stack.Screen name="PgCancellationPolicy" component={PgCancellationPolicyScreen} />
        <Stack.Screen name="PgLegal"               component={PgLegalScreen} />
        <Stack.Screen name="PgSupport"              component={PgSupportScreen} />
        <Stack.Screen name="PgAbout"                component={PgAboutScreen} />
        <Stack.Screen name="PgCampaigns"            component={PgCampaignsScreen} />
        <Stack.Screen name="PgRewards"              component={PgRewardsScreen} />

      </Stack.Navigator>
      {/* Opens the Live Draw on any screen when a draw the customer entered is published. */}
      <AppLiveDrawWatcher navigationRef={navigationRef} />
      {/* Prompts the user to update when a newer store version is published. */}
      <AppUpdateWatcher />
    </NavigationContainer>
  );
};

export default AppNavigator;
