import {
  getProductImages as requestProductImages,
  getProductVariants as requestProductVariants,
} from "./physicalGoldApi";

// Catalog tiles, search, and details sometimes request the same product together.
// Share requests while they are in flight so prices and availability stay fresh.
function shareInFlight(request) {
  const inFlight = new Map();
  return (productId) => {
    const key = String(productId);
    const current = inFlight.get(key);
    if (current) return current;

    const pending = request(productId).finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
    return pending;
  };
}

export const getProductImages = shareInFlight(requestProductImages);
export const getProductVariants = shareInFlight(requestProductVariants);
