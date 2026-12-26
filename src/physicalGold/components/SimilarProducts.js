import React, { memo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import ProductCard from "./ProductCard";
import { colors, space, type } from "../theme";

// Optional cart props give each card the same ADD → − qty + control as Home.
const SimilarProducts = memo(({
  products, onPress, onAddToCart, addingId, cartVariantIds, cartQtyMap, onChangeQty, qtyBusyVariant, homeStyle,
}) => {
  const [width, setWidth] = useState(0);
  // Show two full cards plus part of the third, so it is clear the row scrolls
  // sideways (exactly two cards looked like a fixed, cut-off grid).
  const cardWidth = width > 0 ? (width - space.sm * 2) / 2.4 : 142;
  if (products.length === 0) return null;
  return (
    <View style={styles.section} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title}>Similar Products</Text>
        {products.length > 2 && <Text style={styles.hint}>Swipe for more →</Text>}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.rail, homeStyle && styles.raisedRail]}>
        {products.map((product) => (
          <View key={product.id} style={{ width: cardWidth }}>
            <ProductCard
              homeStyle={homeStyle}
              lightActions={homeStyle}
              product={product}
              onPress={onPress}
              onAddToCart={onAddToCart}
              addingCart={addingId === String(product.id)}
              cartVariantIds={cartVariantIds}
              cartQtyMap={cartQtyMap}
              onChangeQty={onChangeQty}
              qtyBusyVariant={qtyBusyVariant}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  section: { marginBottom: space.md },
  titleRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: space.sm },
  title: { ...type.title, color: colors.text },
  hint: { ...type.caption, color: colors.textMuted },
  rail: { gap: space.sm },
  raisedRail: { padding: space.xs },
});

export default SimilarProducts;
