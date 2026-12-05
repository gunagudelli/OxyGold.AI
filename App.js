import React, { useEffect, useRef, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Provider, useDispatch } from "react-redux";
import store from "./src/store";
import { setTokens } from "./src/store/authSlice";
import {
  setStore,
  loadPersistedTokens,
  setSessionExpiredHandler,
} from "./src/services/apiClient";
import { SessionProvider } from "./src/contexts/SessionContext";
import AppNavigator from "./src/navigation/AppNavigator";
import ErrorBoundary from "./src/components/ErrorBoundary";
import PgLoader from "./src/physicalGold/components/PgLoader";
import { colors } from "./src/physicalGold/theme";

// Wire Redux store into apiClient at module load time — before any component renders.
// This ensures getToken() works from the very first API call.
setStore(store);

const AppWithHydration = () => {
  const dispatch = useDispatch();
  const navRef = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Register the global session-expired handler.
    // When refresh token fails anywhere in the app, this resets the stack to Login.
    const handleSessionExpired = () => {
      // Mid-payment: don't yank the customer off the payment screen — it
      // shows a "Pending" state (verification failed with SESSION_EXPIRED)
      // instead of losing track of a payment that may have gone through.
      if (navRef.current?.getCurrentRoute?.()?.name === "PgPaymentHandler") {
        Alert.alert(
          "Session Expired",
          "Your session expired while we were confirming your payment. Please don't pay again — log in and check My Orders for the latest status.",
        );
        return;
      }
      navRef.current?.reset({ index: 0, routes: [{ name: "PgHome" }] });
      Alert.alert(
        "Session Expired",
        "You've been logged out because your session expired. Please log in again.",
      );
    };

    setSessionExpiredHandler(handleSessionExpired);

    // Hydrate Redux from persisted tokens on cold start
    (async () => {
      const tokens = await loadPersistedTokens();
      if (tokens?.accessToken) {
        // `tokens.expiresIn` is relative to when it was originally issued
        // (login/refresh), not to this cold start — recompute the absolute
        // expiry from the persisted `storedAt` timestamp instead of letting
        // the reducer treat "now" as the issue time.
        const tokenExpiresAt =
          tokens.storedAt && tokens.expiresIn
            ? tokens.storedAt + (tokens.expiresIn - 30) * 1000
            : null;
        dispatch(setTokens({ ...tokens, tokenExpiresAt }));
      } else {
      }
      setReady(true);
    })();
  }, []);

  if (!ready) return <PgLoader label="Opening OXYGOLD.AI…" dark />;

  return (
    <SessionProvider navigationRef={navRef}>
      <AppNavigator navigationRef={navRef} />
    </SessionProvider>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <Provider store={store}>
        <SafeAreaProvider>
          <StatusBar style="light" backgroundColor={colors.chromeDeep} />
          <AppWithHydration />
        </SafeAreaProvider>
      </Provider>
    </ErrorBoundary>
  );
}
