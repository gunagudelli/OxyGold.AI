import React, { memo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";

// onLoadSize(width, height): reports the source image's real dimensions so a
// caller can size a frame to the image's own aspect ratio (no cropping).
function ProductImage({ uri, style, priority = "normal", onLoadSize }) {
  const [failedUri, setFailedUri] = useState(null);
  if (!uri || failedUri === uri) {
    return (
      <View style={[styles.placeholder, style]} accessible={false}>
        <Ionicons name="diamond-outline" size={22} color={colors.textMuted} />
      </View>
    );
  }
  return (
    <Image
      source={uri}
      style={style}
      contentFit="contain"
      cachePolicy="memory-disk"
      recyclingKey={uri}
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

const styles = StyleSheet.create({
  placeholder: { alignItems: "center", justifyContent: "center" },
});

export default memo(ProductImage);
