import React, { memo, useState } from "react";
import { Image as ReactNativeImage, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";
import { unsignedUrl } from "../utils/stableData";

// A development client can be older than the JavaScript bundle and may not
// contain ExpoImage yet. Keep product screens usable in that case; rebuilt
// clients still use expo-image with its better caching and loading behavior.
const ExpoImage = (() => {
  try {
    return require("expo-image").Image;
  } catch (_error) {
    return null;
  }
})();

// onLoadSize(width, height): reports the source image's real dimensions so a
// caller can size a frame to the image's own aspect ratio (no cropping).
function ProductImage({ uri, style, priority = "normal", onLoadSize }) {
  const [failedUri, setFailedUri] = useState(null);
  // Image links are re-signed on every API call (same file, new signature).
  // Cache by the link without its signature so a re-signed link shows the
  // already-loaded picture at once instead of blanking and downloading again.
  const cacheKey = unsignedUrl(uri);
  if (!uri || failedUri === uri) {
    return (
      <View style={[styles.placeholder, style]} accessible={false}>
        <Ionicons name="diamond-outline" size={22} color={colors.textMuted} />
      </View>
    );
  }
  if (ExpoImage) {
    return (
      <ExpoImage
        source={cacheKey && cacheKey !== uri ? { uri, cacheKey } : uri}
        style={style}
        contentFit="contain"
        cachePolicy="memory-disk"
        recyclingKey={cacheKey}
        transition={0}
        priority={priority}
        onError={() => setFailedUri(uri)}
        onLoad={onLoadSize ? (e) => {
          const w = e?.source?.width;
          const h = e?.source?.height;
          if (w > 0 && h > 0) onLoadSize(w, h);
        } : undefined}
      />
    );
  }

  return (
    <ReactNativeImage
      source={{ uri }}
      style={style}
      resizeMode="contain"
      onError={() => setFailedUri(uri)}
      onLoad={onLoadSize ? (e) => {
        const source = e?.nativeEvent?.source;
        const w = source?.width;
        const h = source?.height;
        if (w > 0 && h > 0) onLoadSize(w, h);
      } : undefined}
    />
  );
}

const styles = StyleSheet.create({
  placeholder: { alignItems: "center", justifyContent: "center" },
});

export default memo(ProductImage);
