// ─── OxyGold Physical Gold — design system ──────────────────────────────────
// One source of truth for colours, type, spacing and corners. Every screen's
// palette has been normalised to these values; new UI should import from here
// instead of hard-coding hex values or sizes.
//
//   import { colors, type, space, radius } from "../theme";
//
// Dark brown anchors actions and navigation. Pale gold highlights offers.

export const colors = {
  // Brand
  primary: "#4C3322",
  primaryLight: "#866344",
  primaryTint: "#F4EAE0",
  primaryBorder: "#D9C6B3",

  // Main call-to-action (Place Order / Checkout / Buy) — use sparingly
  cta: "#4C3322",

  // Text
  text: "#31251C",
  textSecondary: "#544438",
  textMuted: "#6F5D4E",
  textDisabled: "#9E9E9E",
  onPrimary: "#FFFFFF",

  // Surfaces
  bg: "#FFFFFF",
  bgSubtle: "#FAF7F2",
  footerBg: "#FBF6EC", // light cream for the bottom tab bar & sticky footers
  divider: "#EEE4D8",
  border: "#E5D8CA",

  // Status
  success: "#1F8A4C", // savings, FREE, price up
  successDark: "#15803D",
  successTint: "#EAF8F1",
  danger: "#AF3028",
  wishlist: "#E53935", // filled wishlist heart
  dangerTint: "#FDECEA",
  warning: "#F59E0B",
  warningTint: "#FFF8E6",

  // Header / footer chrome
  chrome: "#4D3424",
  chromeDeep: "#38271B",
  chromeSoft: "#644832",
  onChromeMuted: "#EEDFD0",
  offer: "#704B0A",
  offerBg: "#F7EACE",
};

// Type scale — use only these sizes.
export const type = {
  caption: { fontSize: 11, color: colors.textMuted },
  small: { fontSize: 12, color: colors.textSecondary },
  body: { fontSize: 13, color: colors.text },
  bodyStrong: { fontSize: 13, fontWeight: "600", color: colors.text },
  label: { fontSize: 14, fontWeight: "500", color: colors.text },
  title: { fontSize: 16, fontWeight: "600", color: colors.text },
  heading: { fontSize: 18, fontWeight: "600", color: colors.text },
  price: { fontSize: 15, fontWeight: "600", color: colors.text },
  priceLarge: { fontSize: 20, fontWeight: "600", color: colors.text },
  display: { fontSize: 24, fontWeight: "600", color: colors.text },
};

// Spacing — multiples of 4.
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

// Corners.
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export default { colors, type, space, radius };
