import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { Linking, Modal, Platform, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Updates from "expo-updates";
import appConfig from "../../app.json";
import { API_APP_VERSION } from "../constants/api";
import { apiGet, extractData } from "../services/apiClient";
import useAppActive from "../physicalGold/hooks/useAppActive";
import { useCurrentRoute } from "../physicalGold/components/campaigns/liveDrawRegistry";
import PgActionButton from "../physicalGold/components/PgActionButton";
import { colors, radius, shadow, space, type } from "../physicalGold/theme";
import { getPlatformType, getStoreUrls, isNewerVersion, normalizeVersion } from "../utils/appVersion";

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

// Never interrupt splash, checkout, payment, or invoice viewing.
const HOLD_ROUTES = new Set([
  "Splash",
  "PgCheckout",
  "PgPaymentMethod",
  "PgPaymentHandler",
  "PgPaymentStatus",
  "PgAddress",
  "PgInvoiceViewer",
]);

function AppUpdateWatcher() {
  const appActive = useAppActive();
  const route = useCurrentRoute();
  const platformType = getPlatformType(Platform.OS);
  const currentVersion = normalizeVersion(appConfig?.expo?.version);

  const [availableVersion, setAvailableVersion] = useState(null);
  const [dismissedVersion, setDismissedVersion] = useState(null);
  const [openingStore, setOpeningStore] = useState(false);

  const [otaAvailable, setOtaAvailable] = useState(false);
  const [downloadingOta, setDownloadingOta] = useState(false);
  const [otaError, setOtaError] = useState("");

  const lastCheckedAtRef = useRef(0);
  const inFlightRef = useRef(false);
  const lastOtaCheckedAtRef = useRef(0);
  const otaInFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => () => {
    mountedRef.current = false;
  }, []);

  const checkVersion = useCallback(async () => {
    if (!platformType || !currentVersion || inFlightRef.current) return;
    if (Date.now() - lastCheckedAtRef.current < CHECK_INTERVAL_MS) return;

    inFlightRef.current = true;
    lastCheckedAtRef.current = Date.now();
    try {
      const res = await apiGet(API_APP_VERSION, { params: { type: platformType } });
      if (!mountedRef.current) return;
      const data = extractData(res);
      const remoteVersion = normalizeVersion(data?.version);
      if (remoteVersion && isNewerVersion(remoteVersion, currentVersion)) {
        setAvailableVersion(remoteVersion);
      } else {
        setAvailableVersion(null);
      }
    } catch {
      // Version check is best-effort; never block the user on a network error.
    } finally {
      inFlightRef.current = false;
    }
  }, [platformType, currentVersion]);

  const checkOtaUpdate = useCallback(async () => {
    if (!Updates.isEnabled || otaInFlightRef.current || otaAvailable) return;
    if (Date.now() - lastOtaCheckedAtRef.current < CHECK_INTERVAL_MS) return;

    otaInFlightRef.current = true;
    lastOtaCheckedAtRef.current = Date.now();
    try {
      const update = await Updates.checkForUpdateAsync();
      if (mountedRef.current && update?.isAvailable) {
        setOtaAvailable(true);
      }
    } catch {
      // OTA check is best-effort; never block the user on a network error.
    } finally {
      otaInFlightRef.current = false;
    }
  }, [otaAvailable]);

  useEffect(() => {
    if (!appActive || route == null || route === "Splash") return;
    checkOtaUpdate();
    checkVersion();
  }, [appActive, route, checkOtaUpdate, checkVersion]);

  const handleOtaUpdate = useCallback(async () => {
    if (downloadingOta) return;
    setOtaError("");
    setDownloadingOta(true);
    try {
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch {
      if (mountedRef.current) {
        setOtaError("Unable to download update. Please check your connection and try again.");
      }
    } finally {
      if (mountedRef.current) setDownloadingOta(false);
    }
  }, [downloadingOta]);

  const handleLater = useCallback(() => {
    if (availableVersion) setDismissedVersion(availableVersion);
  }, [availableVersion]);

  const handleUpdate = useCallback(async () => {
    const urls = getStoreUrls(Platform.OS);
    if (!urls || openingStore) return;

    setOpeningStore(true);
    try {
      const canOpenPrimary = await Linking.canOpenURL(urls.primary).catch(() => false);
      await Linking.openURL(canOpenPrimary ? urls.primary : urls.fallback);
    } catch {
      if (urls.fallback && urls.fallback !== urls.primary) {
        await Linking.openURL(urls.fallback).catch(() => {});
      }
    } finally {
      if (mountedRef.current) setOpeningStore(false);
    }
  }, [openingStore]);

  const hold = !appActive || route == null || HOLD_ROUTES.has(route);
  const showOta = Boolean(otaAvailable && !hold);
  const showStore = Boolean(
    !showOta &&
    availableVersion &&
    availableVersion !== dismissedVersion &&
    !hold,
  );

  if (!showOta && !showStore) return null;

  const storeLabel = Platform.OS === "ios" ? "App Store" : "Play Store";

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={showOta ? () => {} : handleLater}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconBadge}>
            <Ionicons name="arrow-up-circle-outline" size={32} color={colors.accentGoldInk} />
          </View>

          <Text style={styles.title}>New Version Available</Text>
          <Text style={styles.body}>
            {showOta
              ? "A new version of OXYGOLD.AI is available. Please download and restart the app to continue."
              : `OXYGOLD.AI v${availableVersion} is now available on the ${storeLabel}. Update for the latest improvements and fixes.`}
          </Text>

          {showOta ? (
            otaError ? <Text style={styles.errorText}>{otaError}</Text> : null
          ) : (
            <View style={styles.versionPill}>
              <Text style={styles.versionText}>
                Current: v{currentVersion}  →  Latest: v{availableVersion}
              </Text>
            </View>
          )}

          <View style={styles.actions}>
            {showOta ? (
              <PgActionButton
                label={downloadingOta ? "Downloading & Restarting..." : "Download & Restart"}
                kind="primary"
                size="lg"
                fullWidth
                icon="download-outline"
                loading={downloadingOta}
                onPress={handleOtaUpdate}
              />
            ) : (
              <>
                <PgActionButton
                  label="Update Now"
                  kind="primary"
                  size="lg"
                  fullWidth
                  icon="download-outline"
                  loading={openingStore}
                  onPress={handleUpdate}
                />
                <PgActionButton
                  label="Later"
                  kind="secondary"
                  size="md"
                  fullWidth
                  disabled={openingStore}
                  onPress={handleLater}
                />
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "center",
    alignItems: "center",
    padding: space.xl,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.cardBg,
    borderRadius: radius.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.xl,
    alignItems: "center",
    ...shadow.float,
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: radius.round,
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.ivoryBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.lg,
  },
  title: {
    ...type.heading,
    color: colors.textTitle,
    textAlign: "center",
    marginBottom: space.sm,
  },
  body: {
    ...type.body,
    color: colors.textBody,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: space.md,
  },
  versionPill: {
    backgroundColor: colors.ivory,
    borderColor: colors.ivoryBorder,
    borderWidth: 1,
    borderRadius: radius.badge,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    marginBottom: space.xl,
  },
  versionText: {
    ...type.caption,
    color: colors.accentGoldInk,
    fontWeight: "600",
  },
  errorText: {
    ...type.caption,
    color: colors.danger,
    textAlign: "center",
    marginBottom: space.md,
  },
  actions: {
    width: "100%",
    gap: space.sm,
  },
});

export default memo(AppUpdateWatcher);
