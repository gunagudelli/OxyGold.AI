import React, { memo } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ProductImage from "../ProductImage";
import { UI } from "./campaignUi";
import { PressableScale } from "./motion";

// One eligible product row: photo, name, specs, stock, price and the Buy & Enter action.
// Buy rules match the website: purchase open, purchasable, campaign-eligible and in stock.
function EligibleProductCard({ item, imageUri, isOpen, busy, anyBusy, onOpen, onBuy, divider = false }) {
  const stockKnown = item.stockQuantity != null;
  const inStock = stockKnown ? Number(item.stockQuantity) > 0 : Boolean(item.purchasable);
  const available = Boolean(item.purchasable) && item.campaignEligible !== false && inStock;
  const canBuy = available && isOpen;
  const priceNum = Number(item.price);
  const specs = [
    item.metalCode ?? item.metalType,
    item.purityCode ?? item.purity,
    item.weightGrams != null ? `${item.weightGrams}g` : null,
  ].filter(Boolean);
  const stockText = !inStock ? "Out of stock" : stockKnown ? `${item.stockQuantity} in stock` : "In stock";
  const buttonLabel = !inStock ? "Sold Out" : !available ? "Unavailable" : !isOpen ? "Closed" : "Buy & Enter";

  return (
    <TouchableOpacity style={[styles.card, divider && styles.divider]} activeOpacity={0.85} onPress={() => onOpen(item)}>
      <View style={styles.thumb}>
        <ProductImage uri={imageUri} style={styles.thumbImg} />
        {item.campaignEligible ? (
          <View style={styles.eligible}>
            <Ionicons name="shield-checkmark" size={9} color="#FFFFFF" />
          </View>
        ) : null}
      </View>

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={2}>{item.productName || item.name}</Text>
        {specs.length > 0 && <Text style={styles.specs} numberOfLines={1}>{specs.join("  ·  ")}</Text>}
        <View style={styles.footer}>
          <View style={{ flexShrink: 1 }}>
            {Number.isFinite(priceNum) && priceNum > 0 ? (
              <Text style={styles.price}>₹{priceNum.toLocaleString("en-IN", Number.isInteger(priceNum) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
            ) : null}
            <View style={styles.stockRow}>
              <View style={[styles.stockDot, { backgroundColor: inStock ? UI.live : UI.danger }]} />
              <Text style={styles.stock}>{stockText}</Text>
            </View>
          </View>
          <PressableScale
            style={[styles.btn, !canBuy && styles.btnDisabled]}
            disabled={!canBuy || anyBusy}
            onPress={() => onBuy(item)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canBuy || anyBusy }}
            accessibilityLabel={`${buttonLabel} ${item.productName || ""}`}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                {canBuy && <Ionicons name="bag-add-outline" size={13} color="#FFFFFF" />}
                <Text style={[styles.btnText, !canBuy && styles.btnTextDisabled]}>{buttonLabel}</Text>
              </>
            )}
          </PressableScale>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: UI.line },
  thumb: {
    width: 76,
    height: 76,
    borderRadius: 12,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbImg: { width: 66, height: 66 },
  eligible: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: UI.live,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontSize: 14, fontWeight: "600", color: UI.ink, lineHeight: 19 },
  specs: { fontSize: 12, color: UI.muted },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 4 },
  price: { fontSize: 16, fontWeight: "700", color: UI.ink },
  stockRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 1 },
  stockDot: { width: 6, height: 6, borderRadius: 3 },
  stock: { fontSize: 11, color: UI.muted },
  btn: {
    minWidth: 112,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: UI.green,
  },
  btnDisabled: { backgroundColor: UI.soft },
  btnText: { fontSize: 13, fontWeight: "600", color: "#FFFFFF" },
  btnTextDisabled: { color: UI.muted },
});

export default memo(EligibleProductCard);
