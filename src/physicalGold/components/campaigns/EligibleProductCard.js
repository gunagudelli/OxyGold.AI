import React, { memo } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ProductImage from "../ProductImage";
import { UI } from "./campaignUi";
import { colors as pgColors } from "../../theme";
import { PressableScale } from "./motion";

// One eligible product row: photo, name, specs, stock, price and the Buy action (buying enters the draw).
// Buy rules match the website: purchase open, purchasable, campaign-eligible and in stock.
// hideAction: no Buy button (entries closed, e.g. the Awaiting tab).
function EligibleProductCard({ item, imageUri, isOpen, busy, anyBusy, onOpen, onBuy, divider = false, hideAction = false }) {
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
  const buttonLabel = !inStock ? "Sold Out" : !available ? "Unavailable" : !isOpen ? "Closed" : "Buy";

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
        <View style={styles.metaRow}>
          {specs.length > 0 && <Text style={styles.specs} numberOfLines={1}>{specs.join(" · ")}</Text>}
          <View style={styles.stockRow}>
            <View style={[styles.stockDot, { backgroundColor: inStock ? UI.live : UI.danger }]} />
            <Text style={styles.stock} numberOfLines={1}>{stockText}</Text>
          </View>
        </View>
        <View style={styles.footer}>
          <View style={{ flexShrink: 1 }}>
            {Number.isFinite(priceNum) && priceNum > 0 ? (
              <Text style={styles.price}>₹{priceNum.toLocaleString("en-IN", Number.isInteger(priceNum) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
            ) : null}
          </View>
          {hideAction ? null : (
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
                {canBuy && <Ionicons name="bag-add-outline" size={12} color="#FFFFFF" />}
                <Text style={[styles.btnText, !canBuy && styles.btnTextDisabled]}>{buttonLabel}</Text>
              </>
            )}
          </PressableScale>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 9 },
  divider: { borderTopWidth: 1, borderTopColor: UI.line },
  thumb: {
    width: 60,
    height: 60,
    borderRadius: 10,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbImg: { width: 52, height: 52 },
  eligible: {
    position: "absolute",
    top: 3,
    right: 3,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: UI.live,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 13.5, fontWeight: "600", color: UI.ink, lineHeight: 18 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  specs: { flexShrink: 1, fontSize: 11.5, color: UI.muted },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 3 },
  price: { fontSize: 15, fontWeight: "700", color: pgColors.checkoutCta, fontVariant: ["tabular-nums"] }, // same maroon as Home product prices
  stockRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  stockDot: { width: 6, height: 6, borderRadius: 3 },
  stock: { fontSize: 11, color: UI.muted },
  btn: {
    minWidth: 84,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 9,
    flexDirection: "row",
    gap: 5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: UI.buy, // maroon, same as Buy Now across the app
  },
  btnDisabled: { backgroundColor: UI.soft },
  btnText: { fontSize: 12.5, fontWeight: "600", color: "#FFFFFF" },
  btnTextDisabled: { color: UI.muted },
});

export default memo(EligibleProductCard);
