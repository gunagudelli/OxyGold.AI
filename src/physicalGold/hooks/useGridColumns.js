import { useWindowDimensions } from "react-native";

/**
 * Product-grid columns for the current screen width:
 *   phones < 600dp → 2 · small tablets / foldables 600–899dp → 3 · large tablets ≥ 900dp → 4
 * Re-evaluates on rotation / window resize (useWindowDimensions).
 */
export function gridColumnsForWidth(width) {
  if (width >= 900) return 4;
  if (width >= 600) return 3;
  return 2;
}

export default function useGridColumns() {
  const { width } = useWindowDimensions();
  return gridColumnsForWidth(width);
}
