import React, { memo, useEffect, useState } from "react";
import { InteractionManager } from "react-native";
import {
  getProductImages,
  getProductVariants,
} from "../api/sharedCatalogReads";
import {
  formatCardPrice,
  getCardOffer,
  isCardOutOfStock,
} from "../utils/productCardContent";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import ProductCardFrame from "./ProductCardFrame";
import PgActionButton from "./PgActionButton";
import CardAddControl from "./CardAddControl";

// Resolved product image URLs by product id. Only image addresses are cached
// (prices/variants are always fetched fresh), so a card that appears again —
// after a filter change or on another screen — shows its photo immediately
// instead of flashing a placeholder first.
const imageUriCache = new Map();
// Default variant id per product (fetched ones), so the memo check below knows
// which cart entry belongs to a card.
const variantIdCache = new Map();

function ProductCard({
  product,
  onPress,
  isInWishlist,
  onWishlistToggle,
  onAddToCart,
  addingCart,
  cartVariantIds,
  cartQtyMap,
  onChangeQty,
  qtyBusyVariant,
  onBuyNow,
  buyingNow,
  onViewDetails,
  joined,
  homeStyle,
  lightActions,
}) {
  const productId = product?.id;
  const embeddedVariant = product?.variants?.[0];
  const needsVariant = Boolean(onAddToCart || onBuyNow);
  const directImage = resolveImageUrl(
    product?.imageUrl || product?.image || embeddedVariant?.imageUrl,
  );
  const cacheKey = productId != null ? String(productId) : null;
  const cachedImage =
    cacheKey && imageUriCache.has(cacheKey)
      ? imageUriCache.get(cacheKey)
      : undefined;
  const [image, setImage] = useState(null);
  const [variantResult, setVariantResult] = useState(null);

  useEffect(() => {
    if (!productId || directImage || cachedImage !== undefined) return;
    let active = true;
    const task = InteractionManager.runAfterInteractions(() => {
      getProductImages(productId)
        .then((data) => {
          const uri =
            resolveImageUrl(
              data?.frontViewUrl || data?.imageUrl || data?.url,
            ) || null;
          imageUriCache.set(String(productId), uri);
          if (active) setImage({ productId, uri });
        })
        .catch(() => {});
    });
    return () => {
      active = false;
      task.cancel();
    };
  }, [productId, directImage, cachedImage]);

  useEffect(() => {
    if (!productId || embeddedVariant?.id || !needsVariant) return;
    let active = true;
    const task = InteractionManager.runAfterInteractions(() => {
      getProductVariants(productId)
        .then((result) => {
          const data = result?.data || result;
          const variants =
            data?.listVariantResponse ||
            data?.variants ||
            (Array.isArray(data) ? data : []);
          if (variants[0]?.id != null) variantIdCache.set(String(productId), String(variants[0].id));
          if (active) setVariantResult({ productId, variant: variants[0] });
        })
        .catch(() => {});
    });
    return () => {
      active = false;
      task.cancel();
    };
  }, [productId, embeddedVariant?.id, needsVariant]);

  const variant =
    (variantResult?.productId === productId && variantResult?.variant) ||
    embeddedVariant;
  const rawPrice =
    variant?.price ||
    product?.minPrice ||
    product?.priceRange ||
    product?.price ||
    product?.basePrice ||
    product?.amount;
  const offer = getCardOffer(variant?.price, variant?.mrp);
  const variantId = variant?.id;
  const inCart = Boolean(variantId && cartVariantIds?.has(String(variantId)));
  const outOfStock =
    isCardOutOfStock(variant?.status, variant?.stockQuantity) ||
    isCardOutOfStock(product?.status || product?.productStatus);
  const openDetails = () => onPress?.(product);
  const name = String(
    product?.productName || product?.name || product?.title || "Gold Product",
  ).trim();
  // Cart-capable lists get the small ADD / − qty + / SOLD OUT control on the
  // image corner; tapping the card itself opens the product.
  let action = null;
  let mediaAction = null;
  if (onAddToCart) {
    mediaAction = (
      <CardAddControl
        homeStyle={homeStyle}
        lightActions={lightActions}
        name={name}
        outOfStock={outOfStock}
        disabled={!variantId}
        loading={addingCart}
        inCart={inCart && !!onChangeQty}
        qty={cartQtyMap?.[String(variantId)]?.qty || 1}
        qtyBusy={qtyBusyVariant === String(variantId)}
        onAdd={() => onAddToCart(product, variant)}
        onIncrement={() => onChangeQty?.(productId, variantId, 1)}
        onDecrement={() => onChangeQty?.(productId, variantId, -1)}
        onBuyNow={onBuyNow && (() => onBuyNow(product, variant))}
        buyingNow={buyingNow}
      />
    );
  } else if (onBuyNow) {
    action = (
      <PgActionButton
        compact
        tone="checkout"
        label={outOfStock ? "Out of stock" : "Buy Now"}
        onPress={() => onBuyNow(product, variant)}
        disabled={!variantId || outOfStock}
        loading={buyingNow}
      />
    );
  }

  return (
    <ProductCardFrame
      name={name}
      weight={variant?.weight || variant?.weightInGrams || product?.weight}
      purity={variant?.purity || product?.purity || product?.goldPurity}
      imageUri={
        directImage ||
        cachedImage ||
        (image?.productId === productId ? image.uri : null)
      }
      imageLoading={
        !directImage &&
        cachedImage === undefined &&
        image?.productId !== productId
      }
      onPress={openDetails}
      onWishlistPress={onWishlistToggle && (() => onWishlistToggle(product))}
      saved={isInWishlist}
      price={formatCardPrice(rawPrice)}
      offer={offer}
      status={outOfStock ? "Out of stock" : undefined}
      mediaAction={mediaAction}
      homeStyle={homeStyle}
      joined={joined}
    >
      {action}
    </ProductCardFrame>
  );
}

// Every card gets the whole cart (cartQtyMap / cartVariantIds / qtyBusyVariant),
// so a change to one item would re-render every card. Re-render only when
// something that affects THIS card changed: its own cart entry, its busy state,
// or any other prop. (Unknown variant yet → compare the cart props as before.)
const CART_PROPS = new Set(["cartQtyMap", "cartVariantIds", "qtyBusyVariant"]);
function sameCard(prev, next) {
  for (const key in next) {
    if (!CART_PROPS.has(key) && prev[key] !== next[key]) return false;
  }
  for (const key in prev) {
    if (!(key in next)) return false;
  }
  const embedded = next.product?.variants?.[0]?.id;
  const vid = embedded != null ? String(embedded) : variantIdCache.get(String(next.product?.id));
  if (vid == null) {
    return prev.cartQtyMap === next.cartQtyMap
      && prev.cartVariantIds === next.cartVariantIds
      && prev.qtyBusyVariant === next.qtyBusyVariant;
  }
  return Boolean(prev.cartVariantIds?.has(vid)) === Boolean(next.cartVariantIds?.has(vid))
    && (prev.cartQtyMap?.[vid]?.qty || 1) === (next.cartQtyMap?.[vid]?.qty || 1)
    && (prev.qtyBusyVariant === vid) === (next.qtyBusyVariant === vid);
}

export default memo(ProductCard, sameCard);
