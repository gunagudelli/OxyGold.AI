import * as pgTheme from "../theme";
import ProductImage from "./ProductImage";
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getProductVariants, getProductImages, getVariantPriceBreakup } from "../api/physicalGoldApi";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import { getProductCardCopy } from "../utils/productCardContent";

// ─── Product quick view (Home) ──────────────────────────────────────────────
// Bottom sheet opened by tapping a product card on Home: image, name, weight
// options, price, GST note and Buy Now — without leaving Home. "View Full
// Details" still goes to the full Product Details screen.
const C = {
  navy: pgTheme.colors.text,
  grey: pgTheme.colors.textMuted,
  line: pgTheme.colors.divider,
  gold: pgTheme.colors.brandGold,
  violet: pgTheme.colors.primary,
  green: pgTheme.colors.success,
  accent: pgTheme.colors.primary,
};
const fmt = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

// onAddToCart (preferred) shows "Add to Cart" — or "Go to Cart" when the
// selected variant is already in `cartVariantIds`; onBuyNow is kept for any
// caller that still wants the old Buy Now button.
const ProductQuickViewSheet = ({
  visible, product, onClose, onBuyNow, buyingNow, onViewFull,
  onAddToCart, addingCart, cartVariantIds,
}) => {
  const [loading, setLoading] = useState(false);
  const [variants, setVariants] = useState([]);
  const [selected, setSelected] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [description, setDescription] = useState("");
  const [breakup, setBreakup] = useState(null);

  const name = product?.productName || product?.name || "Product";
  const isSilver = [name, product?.categoryName, selected?.purity].some((v) => /silver/i.test(String(v || "")));
  const metalColor = isSilver ? C.violet : C.gold;

  // Load variants + image whenever a new product is opened.
  useEffect(() => {
    if (!visible || !product?.id) return;
    let alive = true;
    setLoading(true);
    setVariants([]);
    setSelected(null);
    setBreakup(null);
    setDescription(product?.description || "");
    setImageUrl(resolveImageUrl(product?.imageUrl || product?.image) || null);

    // Search/Home products carry mrp on their embedded variants; the
    // variants endpoint often doesn't, so backfill from there.
    const navVariants = product?.variants || [];
    getProductVariants(product.id)
      .then((res) => {
        if (!alive) return;
        const inner = res?.data || res;
        const list = inner?.listVariantResponse || inner?.variants || (Array.isArray(inner) ? inner : []);
        const prod = inner?.productResponse || inner?.product;
        if (prod?.description) setDescription(prod.description);
        const mapped = list.map((v) => {
          const nav = navVariants.find((nv) => String(nv.id) === String(v.id)) || navVariants[0];
          return {
            id: v.id,
            price: Number(v.price) || 0,
            mrp: Number(v.mrp || nav?.mrp) || 0,
            weight: v.weight || v.weightInGrams || 0,
            purity: v.purity || "",
            stockQuantity: v.stockQuantity ?? null,
          };
        });
        setVariants(mapped);
        setSelected(mapped[0] || null);
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false));

    if (!product?.imageUrl && !product?.image) {
      getProductImages(product.id)
        .then((imgs) => alive && setImageUrl(imgs?.frontViewUrl || imgs?.imageUrl || null))
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [visible, product?.id]);

  // Price breakup for the selected weight — tells us whether GST is waived.
  useEffect(() => {
    if (!selected?.id) return;
    let alive = true;
    setBreakup(null);
    getVariantPriceBreakup(selected.id)
      .then((d) => alive && setBreakup(d || null))
      .catch(() => {});
    return () => { alive = false; };
  }, [selected?.id]);

  const price = selected?.price || 0;
  const mrp = selected?.mrp || 0;
  const offPct = mrp > price && price > 0 ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const gstWaived = Number(breakup?.discountAmount) > 0;
  const outOfStock = selected?.stockQuantity === 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />

        <View style={s.sheet}>
          <View style={s.handle} />
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" style={s.close} onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="close" size={20} color={C.navy} />
          </TouchableOpacity>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
            {/* Image */}
            <View style={s.imageBox}>
              {imageUrl ? (
                <ProductImage uri={imageUrl} style={s.image} />
              ) : (
                <Ionicons name="image-outline" size={40} color={pgTheme.colors.textDisabled} />
              )}
              {offPct > 0 && (
                <View style={s.offBadge}>
                  <Text style={s.offBadgeText}>{offPct}% OFF</Text>
                </View>
              )}
            </View>

            {/* Clean name + weight · purity — same text as the product cards */}
            {(() => {
              const { title, metadata } = getProductCardCopy(name, selected?.weight, selected?.purity);
              return (
                <>
                  <Text style={s.name}>{title}</Text>
                  {!!metadata && <Text style={s.purity}>{metadata}</Text>}
                </>
              );
            })()}

            {loading ? (
              <ActivityIndicator style={{ marginVertical: pgTheme.space.xl }} color={metalColor} />
            ) : (
              <>
                {/* Price */}
                <View style={s.priceRow}>
                  <Text style={s.price}>₹{fmt(price)}</Text>
                  {offPct > 0 && <Text style={s.mrp}>₹{fmt(mrp)}</Text>}
                </View>
                {gstWaived && (
                  <View style={s.gstTag}>
                    <Ionicons name="checkmark-circle" size={14} color={C.green} />
                    <Text style={s.gstTagText}>GST FREE · Paid by OXYGOLD.AI</Text>
                  </View>
                )}

                {/* Weight options */}
                {variants.length > 1 && (
                  <>
                    <Text accessibilityRole="header" style={s.sectionLabel}>Select Weight</Text>
                    <View style={s.chips}>
                      {variants.map((v) => {
                        const active = String(v.id) === String(selected?.id);
                        return (
                          <TouchableOpacity accessibilityRole="button"
                            key={v.id}
                            onPress={() => setSelected(v)}
                            activeOpacity={0.8}
                            style={[s.chip, active && { borderColor: metalColor, backgroundColor: `${metalColor}12` }]}
                          >
                            <Text style={[s.chipText, active && { color: metalColor, fontWeight: "700" }]}>
                              {v.weight}g
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </>
                )}
                {variants.length === 1 && !!selected?.weight && (
                  <Text style={s.weightOnly}>Weight: {selected.weight}g</Text>
                )}

                {/* Description */}
                {!!description && (
                  <Text style={s.desc} numberOfLines={3}>{description}</Text>
                )}
              </>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={s.footer}>
            <TouchableOpacity accessibilityRole="button"
              style={s.detailsBtn}
              onPress={() => onViewFull?.(product)}
              activeOpacity={0.8}
            >
              <Text style={s.detailsBtnText}>View Details</Text>
            </TouchableOpacity>
            {(() => {
              const useCart = !!onAddToCart;
              const busy = useCart ? addingCart : buyingNow;
              const inCart = useCart && !!selected?.id && !!cartVariantIds?.has?.(String(selected.id));
              const label = outOfStock ? "Out of Stock" : useCart ? (inCart ? "Go to Cart" : "Add to Cart") : "Buy Now";
              const variant = selected ? { id: selected.id, weight: selected.weight, purity: selected.purity } : null;
              return (
                <TouchableOpacity accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ disabled: !selected || outOfStock || !!busy, busy: !!busy }}
                  style={[s.buyBtn, (!selected || outOfStock || busy) && s.buyBtnDisabled]}
                  disabled={!selected || outOfStock || !!busy}
                  onPress={() => (useCart ? onAddToCart(product, variant) : onBuyNow?.(product, variant))}
                  activeOpacity={0.85}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={pgTheme.colors.buyNowInk} />
                  ) : (
                    <Text style={s.buyBtnText}>{label}</Text>
                  )}
                </TouchableOpacity>
              );
            })()}
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default ProductQuickViewSheet;

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: pgTheme.colors.overlay, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: pgTheme.colors.bg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: "85%",
    paddingTop: pgTheme.space.sm,
  },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: pgTheme.colors.border },
  close: {
    position: "absolute",
    top: 12,
    right: 14,
    zIndex: 2,
    width: 32,
    height: 32,
    borderRadius: pgTheme.radius.lg,
    backgroundColor: pgTheme.colors.bgSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { paddingHorizontal: 20, paddingTop: pgTheme.space.lg, paddingBottom: pgTheme.space.md },
  imageBox: {
    height: 200,
    borderRadius: pgTheme.radius.lg,
    backgroundColor: pgTheme.colors.bgSubtle,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  image: { width: "80%", height: "90%" },
  offBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    backgroundColor: pgTheme.colors.offerBg,
    borderRadius: 6,
    paddingHorizontal: pgTheme.space.sm,
    paddingVertical: 3,
  },
  offBadgeText: { color: pgTheme.colors.offer, fontSize: pgTheme.type.caption.fontSize, fontWeight: "700" },
  name: { marginTop: 14, fontSize: pgTheme.type.heading.fontSize, fontWeight: "500", color: C.navy },
  purity: { marginTop: 3, fontSize: pgTheme.type.body.fontSize, color: pgTheme.colors.cardMuted },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: pgTheme.space.sm, marginTop: 10 },
  price: { fontSize: pgTheme.type.priceLarge.fontSize, fontWeight: "700", color: C.navy },
  mrp: { fontSize: pgTheme.type.label.fontSize, color: C.grey, textDecorationLine: "line-through" },
  gstTag: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    marginTop: pgTheme.space.sm,
    backgroundColor: pgTheme.colors.successTint,
    borderRadius: pgTheme.radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  gstTagText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: C.green },
  sectionLabel: { marginTop: pgTheme.space.lg, marginBottom: pgTheme.space.sm, fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: C.navy },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: pgTheme.space.sm },
  chip: {
    minWidth: 60,
    alignItems: "center",
    borderWidth: 1.2,
    borderColor: C.line,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: pgTheme.space.sm,
  },
  chipText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: C.navy },
  weightOnly: { marginTop: pgTheme.space.md, fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: C.navy },
  desc: { marginTop: 14, fontSize: pgTheme.type.body.fontSize, lineHeight: 19, color: C.grey },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: pgTheme.space.md,
    paddingBottom: pgTheme.space.xl,
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  detailsBtn: {
    minHeight: pgTheme.layout.touchTarget,
    flex: 1,
    borderRadius: pgTheme.radius.sm,
    borderWidth: 1,
    borderColor: pgTheme.colors.goldAccent,
    backgroundColor: pgTheme.colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  detailsBtnText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: pgTheme.colors.goldText },
  buyBtn: {
    minHeight: pgTheme.layout.touchTarget,
    flex: 1,
    borderRadius: pgTheme.radius.sm,
    backgroundColor: pgTheme.colors.buyNowBg,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  buyBtnDisabled: { opacity: 0.5 },
  buyBtnText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: pgTheme.colors.buyNowInk },
});
