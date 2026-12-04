import { useCallback, useEffect, useState } from "react";
import { getVariantPriceBreakup } from "../api/physicalGoldApi";

export default function useVariantPriceBreakup(variantId) {
  const [priceBreakup, setPriceBreakup] = useState(null);
  const [priceBreakupLoading, setPriceBreakupLoading] = useState(false);
  const [priceBreakupError, setPriceBreakupError] = useState(false);
  const [priceBreakupRetry, setPriceBreakupRetry] = useState(0);
  // Price breakup (GST + making charges) — refetched whenever the selected
  // variant changes, since each variant has its own price and so its own
  // breakup. Fails soft so a breakup hiccup never blocks the main price.
  useEffect(() => {
    let alive = true;
    if (!variantId) {
      setPriceBreakup(null);
      setPriceBreakupLoading(false);
      setPriceBreakupError(false);
      return;
    }
    setPriceBreakup(null);
    setPriceBreakupError(false);
    setPriceBreakupLoading(true);
    getVariantPriceBreakup(variantId)
      .then((data) => {
        if (!alive) return;
        if (data && data.variantPrice != null && data.totalAmount != null) {
          setPriceBreakup(data);
        } else {
          setPriceBreakupError(true);
        }
      })
      .catch(() => { if (alive) setPriceBreakupError(true); })
      .finally(() => { if (alive) setPriceBreakupLoading(false); });
    return () => { alive = false; };
  }, [variantId, priceBreakupRetry]);

  const retryPriceBreakup = useCallback(() => setPriceBreakupRetry((attempt) => attempt + 1), []);
  return { priceBreakup, priceBreakupLoading, priceBreakupError, retryPriceBreakup };
}
