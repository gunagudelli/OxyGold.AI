import { useEffect, useState } from "react";
import { getProductImages } from "../../api/physicalGoldApi";
import { resolveImageUrl } from "../../utils/resolveImageUrl";

// Prize photo for a published winner: the result's own image, else the
// product's photo looked up by productId (read-only product images endpoint,
// the same lookup the prize list uses), cached for the app session.
// Once a photo is showing it stays: a later re-render (e.g. the page's own
// refresh handing over a different image address) never blanks it.
const cache = new Map();

export function usePrizePhoto(info, enabled = true) {
  const own = info?.rewardImageUrl || null;
  const pid = info?.rewardProductId ?? null;
  const [url, setUrl] = useState(() => own || (pid != null ? cache.get(pid) || null : null));
  useEffect(() => {
    if (own) {
      setUrl((u) => u || own);
      return undefined;
    }
    if (!enabled || pid == null) return undefined;
    if (cache.has(pid)) {
      const hit = cache.get(pid);
      if (hit) setUrl((u) => u || hit);
      return undefined;
    }
    let alive = true;
    getProductImages(pid)
      .then((imgs) => {
        const raw = imgs ? imgs.frontViewUrl || imgs.topViewUrl || imgs.backViewUrl || null : null;
        const found = raw ? resolveImageUrl(raw) : null;
        cache.set(pid, found);
        if (alive && found) setUrl((u) => u || found);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [own, pid, enabled]);
  return url;
}
