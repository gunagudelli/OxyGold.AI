import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getOxygoldRates } from "../api/physicalGoldApi";

export default function useLiveMetalRates(isCategoryScreen) {
  // Live gold / silver rates
  const [goldRate, setGoldRate] = useState({
    price: null,
    changePct: null,
    direction: null,
    changeAmount: null,
    changedAt: null,
  });
  const [gold22kRate, setGold22kRate] = useState({
    price: null,
    changePct: null,
    direction: null,
    changeAmount: null,
    changedAt: null,
  });
  const [silverRate, setSilverRate] = useState({
    price: null,
    changePct: null,
    direction: null,
    changeAmount: null,
    changedAt: null,
  });

  // When the live rates were last fetched — shown as "Updated 12:30 PM".
  const [ratesUpdatedAt, setRatesUpdatedAt] = useState(null);
  const [ratesUnavailable, setRatesUnavailable] = useState(false);

  // ── Live gold / silver rates — direction is vs. the last rate we saw ───────
  // Pull-to-refresh uses the same fetch as the 30-second polling interval.
  const loadRatesRef = useRef(async () => {});

  useEffect(() => {
    let alive = true;

    const SETTERS = {
      gold: setGoldRate,
      gold22k: setGold22kRate,
      silver: setSilverRate,
    };

    const applyRate = async (kind, price) => {
      if (!price) return;
      // One JSON blob per metal — holds the last known price AND the last
      // *actual* change event (amount/direction/when), so that when a poll
      // brings back the same price again, we keep showing how much it last
      // moved and how long ago, instead of the badge just disappearing.
      const storageKey = `pg_rate_${kind}`;
      let stored = null;
      try {
        const raw = await AsyncStorage.getItem(storageKey);
        stored = raw ? JSON.parse(raw) : null;
      } catch {}
      if (!alive) return;

      let direction = stored?.direction ?? null;
      let changePct = stored?.changePct ?? null;
      let changeAmount = stored?.changeAmount ?? null;
      let changedAt = stored?.changedAt ?? null;

      if (stored?.price && stored.price > 0 && stored.price !== price) {
        direction = price > stored.price ? "up" : "down";
        changePct = ((price - stored.price) / stored.price) * 100;
        changeAmount = Math.abs(price - stored.price);
        changedAt = Date.now();
      }

      SETTERS[kind]((previous) => {
        if (previous.price === price && previous.changePct === changePct &&
            previous.direction === direction && previous.changeAmount === changeAmount &&
            previous.changedAt === changedAt) return previous;
        return { price, changePct, direction, changeAmount, changedAt };
      });
      AsyncStorage.setItem(
        storageKey,
        JSON.stringify({ price, changePct, direction, changeAmount, changedAt }),
      ).catch(() => {});
    };

    const loadRates = async () => {
      const rates = await getOxygoldRates();
      if (!alive) return;
      const available = rates && [rates.gold24k, rates.gold22k, rates.silverPerGram].some((price) => price > 0);
      setRatesUnavailable(!available);
      if (!available) return;
      setRatesUpdatedAt(Date.now());
      applyRate("gold", rates.gold24k);
      applyRate("gold22k", rates.gold22k);
      applyRate("silver", rates.silverPerGram);
    };

    loadRatesRef.current = loadRates;
    return () => {
      alive = false;
    };
  }, []);

  // Refresh right away whenever Home is shown or the app comes back to the
  // foreground, then every 30s — only while Home is on screen and the app is
  // open (no polling in the background).
  useFocusEffect(
    useCallback(() => {
      if (isCategoryScreen) return undefined;
      let timer = null;
      const start = () => {
        loadRatesRef.current();
        clearInterval(timer);
        timer = setInterval(() => loadRatesRef.current(), 30000);
      };
      const stop = () => clearInterval(timer);
      if (AppState.currentState === "active") start();
      const sub = AppState.addEventListener("change", (s) => (s === "active" ? start() : stop()));
      return () => {
        stop();
        sub.remove();
      };
    }, [isCategoryScreen]),
  );

  const refreshRates = useCallback(() => loadRatesRef.current(), []);
  return { goldRate, gold22kRate, silverRate, ratesUpdatedAt, ratesUnavailable, refreshRates };
}
