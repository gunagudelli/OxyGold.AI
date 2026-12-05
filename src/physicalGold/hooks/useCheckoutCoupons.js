import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getAvailableCoupons, applyCoupon as applyCouponApi } from "../api/physicalGoldApi";
import { estimateCouponSaving } from "../components/CouponsSheet";

export default function useCheckoutCoupons({ userId, cartTotal, cartSubtotal }) {
  // ── Coupons & offers (same flow as the oxygold.ai web cart) ──
  // The backend validates a code against the current cart (/coupons/apply);
  // the code is then sent with createOrder, which applies it to the order.
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [couponsLoading, setCouponsLoading] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [applyingCouponCode, setApplyingCouponCode] = useState(null);
  const [couponError, setCouponError] = useState("");
  const [showCouponsSheet, setShowCouponsSheet] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const couponDiscount = Number(appliedCoupon?.discountAmount || 0);

  const loadCoupons = useCallback(async () => {
    if (!userId) return;
    setCouponsLoading(true);
    try {
      setAvailableCoupons(await getAvailableCoupons());
    } finally {
      setCouponsLoading(false);
    }
  }, [userId]);

  const handleApplyCoupon = async (code) => {
    const clean = String(code || "").trim().toUpperCase();
    if (!clean) return;
    setApplyingCouponCode(clean);
    setCouponError("");
    try {
      const result = await applyCouponApi(clean);
      setAppliedCoupon({ ...result, couponCode: result?.couponCode || clean });
      setShowCouponsSheet(false);
    } catch (err) {
      setCouponError(err?.message || "Failed to apply coupon.");
    } finally {
      setApplyingCouponCode(null);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponError("");
  };

  // The coupon's discount depends on the cart, so whenever the cart total
  // changes (qty edit, item removed, address/delivery change) re-validate it;
  // if it no longer qualifies, drop it and say why.
  const couponCheckedTotalRef = useRef(null);
  useEffect(() => {
    if (!appliedCoupon?.couponCode) {
      couponCheckedTotalRef.current = null;
      return;
    }
    if (couponCheckedTotalRef.current === null) {
      couponCheckedTotalRef.current = cartTotal;
      return;
    }
    if (couponCheckedTotalRef.current === cartTotal) return;
    couponCheckedTotalRef.current = cartTotal;
    const code = appliedCoupon.couponCode;
    applyCouponApi(code)
      .then((result) => setAppliedCoupon({ ...result, couponCode: result?.couponCode || code }))
      .catch((err) => {
        setAppliedCoupon(null);
        setCouponError(`Coupon ${code} removed: ${err?.message || "no longer applicable"}`);
      });
  }, [cartTotal]);

  // Best saving among coupons this cart already qualifies for — shown as a hint.
  const bestCouponSaving = useMemo(() => availableCoupons
    .filter((c) => Number(cartSubtotal || 0) >= Number(c.minimumOrderAmount || 0))
    .reduce((best, c) => Math.max(best, estimateCouponSaving(c, cartSubtotal)), 0), [availableCoupons, cartSubtotal]);

  return {
    availableCoupons, couponsLoading, appliedCoupon, applyingCouponCode, couponError, setCouponError,
    showCouponsSheet, setShowCouponsSheet, couponInput, setCouponInput, couponDiscount, bestCouponSaving,
    loadCoupons, handleApplyCoupon, handleRemoveCoupon,
  };
}
