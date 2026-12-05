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
  primary: "#38271B",
  primaryLight: "#6A5138",
  primaryTint: "#F3E9D6",
  primaryBorder: "#D8C6A2",
  brandGold: "#B8860B",
  metallicGold: "#D4AF37",
  goldInk: "#76520C",
  champagne: "#F7EDD6",
  silver: "#C0C0C0",
  silverInk: "#55524D",
  silverTint: "#F2F1ED",

  // Main call-to-action (Place Order / Checkout / Buy) — use sparingly
  // One button style app-wide: dark brown with white text. Gold is an accent only.
  cta: "#38271B",
  onCta: "#FFFFFF",
  ctaBorder: "#38271B",

  // Text
  text: "#38271B",
  textSecondary: "#786A58",
  textMuted: "#786A58",
  textDisabled: "#8C7D69",
  onPrimary: "#FFFFFF",

  // Surfaces
  bg: "#FFFFFF",
  background: "#FFFFFF",
  bgSubtle: "#F7F6F3",
  footerBg: "#FFFFFF",
  divider: "#EDEBE6",
  border: "#E6E3DB",
  discountBg: "#EAF2EB",
  discountInk: "#315A44",

  // Status
  success: "#15803D",
  successDark: "#15803D",
  successTint: "#ECF6EE",
  successBorder: "#C5DFC9",
  onDarkSuccess: "#A8E4B1",
  danger: "#AF3028",
  wishlist: "#A33D32",
  dangerTint: "#FDECEA",
  warning: "#855709",
  warningTint: "#FFF1CE",
  dangerBorder: "#EDC6BE",

  // Header / footer chrome
  chrome: "#38271B",
  chromeDeep: "#38271B",
  chromeSoft: "#59402D",
  onChromeMuted: "#E8DAC5",
  offer: "#704B0A",
  offerBg: "#F7EACE",

  // Accents that were hard-coded across several screens (values unchanged)
  textNeutral: "#786A58",
  goldDeep: "#76520C",
  goldSoft: "#EAD29A",
  bronze: "#76520C",
  successStrong: "#156837",
  overlay: "rgba(28,20,14,0.58)",
  imageBackdrop: "#1C140E",
  translucentCard: "rgba(255,255,255,0.92)",
  onDarkBorder: "rgba(255,255,255,0.20)",
  onDarkWash: "rgba(255,255,255,0.12)",
  onDarkText: "#E8DAC5",
  goldWash: "rgba(184,134,11,0.08)",
  goldEdge: "rgba(184,134,11,0.26)",
  shadow: "#38271B",

  // Product card — "warm jewellery" (pending approval before screen-wide rollout)
  cardInk: "#2B2118", // product name (deep brown)
  cardMuted: "#776A5B", // weight · purity, MRP (warm taupe, 5.2:1 on white)
  cardPrice: "#7A5410", // price (gold-brown, 6.8:1 on white)
  cardBorder: "#ECE6DC", // single subtle warm outline
  goldAccent: "#9C7A32", // Add to Cart outline (4.0:1 on white — meets 3:1 for UI borders)
  buyNowBg: "#38271B", // main button: dark brown (one button colour app-wide)
  buyNowInk: "#FFFFFF", // white text on it (14:1)
  goldText: "#6E4C12", // text on Add to Cart / stepper (7.9:1 on white)
  imageTile: "#F7F5F1", // neutral backdrop behind product photos
  footerBand: "#F7F6F3",
  cardInfoBg: "#FFFFFF",
  addToCart: "#96700C", // gold: every Add to Cart button + its qty stepper (white text 4.5:1)
  buyNow: "#A33D32", // maroon for every Buy Now button (white text 6.6:1)
  checkoutCta: "#C2410C", // orange: Checkout / Place Order (pay) / Apply coupon (white text 5.2:1)
  onCheckoutCta: "#FFFFFF",
};

// Type scale — use only these sizes.
export const type = {
  caption: { fontSize: 12, color: colors.textMuted },
  small: { fontSize: 12, color: colors.textSecondary },
  body: { fontSize: 14, color: colors.text },
  bodyStrong: { fontSize: 14, fontWeight: "600", color: colors.text },
  label: { fontSize: 14, fontWeight: "500", color: colors.text },
  title: { fontSize: 16, fontWeight: "600", color: colors.text },
  heading: { fontSize: 18, fontWeight: "600", color: colors.text },
  price: { fontSize: 15, fontWeight: "600", color: colors.text },
  priceLarge: { fontSize: 20, fontWeight: "600", color: colors.text },
  display: { fontSize: 24, fontWeight: "600", color: colors.text },
  hero: { fontSize: 28, fontWeight: "700", color: colors.text },
  heroLarge: { fontSize: 32, fontWeight: "700", color: colors.text },
};

// Spacing — multiples of 4.
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

// Corners.
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export const layout = {
  gutter: space.lg,
  touchTarget: 48,
  cardActionHeight: 42,
  cardButtonHeight: 36, // compact visual height on product cards (touch area stays 48 via hitSlop)
  cardImageMin: 96,
  cardImageMax: 148,
  cardImageRatio: 1.48,
  gridColumns: 2,
  contentMaxWidth: 1000,
  tabletWidth: 720,
  compactGridWidth: 330,
};

export default { colors, type, space, radius, layout };
