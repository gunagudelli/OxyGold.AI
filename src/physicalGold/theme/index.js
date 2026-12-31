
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

  // Text — three levels: primary (titles, prices), secondary (body, labels), muted (captions)
  text: "#30271D",
  textSecondary: "#5C4A3A",
  textMuted: "#786A58",
  textDisabled: "#8C7D69",
  onPrimary: "#FFFFFF",

  // Surfaces
  bg: "#FFFFFF",
  background: "#FFFFFF",
  page: "#FBF7F0", // light warm cream page behind white cards, app-wide (matches Order Details)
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
  // Lucky draw panels (Checkout lucky draw, "Your entry"): a clearly green tint
  // that still reads as green on the cream page.
  luckyGreenBg: "#DDF0E2",
  luckyGreenBorder: "#9FCFAE",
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
  cardInk: "#30271D", // product name (primary text level)
  cardMuted: "#786A58", // weight · purity, MRP (muted text level, 5.2:1 on white)
  cardPrice: "#7A5410", // price (gold-brown, 6.8:1 on white)
  cardBorder: "#ECE6DC", // single subtle warm outline
  goldAccent: "#9C7A32", // Add to Cart outline (4.0:1 on white — meets 3:1 for UI borders)
  buyNowBg: "#38271B", // main button: dark brown (one button colour app-wide)
  buyNowInk: "#FFFFFF", // white text on it (14:1)
  goldText: "#6E4C12", // text on Add to Cart / stepper (7.9:1 on white)
  imageTile: "#F7F5F1", // neutral backdrop behind product photos
  ivory: "#FCF8F0", // warm info panels / tiles (category tiles, tips, deliver-to bar)
  ivoryBorder: "#EADCC2", // their hairline border
  pillBg: "#F5E6C4", // champagne count badges, active chips, icon circles
  pillInk: "#6E4C12", // text on them
  footerBand: "#F7F6F3",
  cardInfoBg: "#FFFFFF",
  addToCart: "#96700C", // gold: every Add to Cart button + its qty stepper (white text 4.5:1)
  buyNow: "#8A2F2B", // maroon for every Buy Now button — same as checkoutCta (one maroon app-wide)
  checkoutCta: "#8A2F2B", // maroon: buy / checkout / place order — white text 8.6:1
  maroonTint: "#F7E8E6", // light maroon wash (active bottom tab)
  onCheckoutCta: "#FFFFFF",

  // ── Design standards (approved 31 Dec 2026) — use these in new / migrated UI ──
  // Actions: maroon is the one primary button colour app-wide.
  actionPrimary: "#8A2F2B",
  onActionPrimary: "#FFFFFF",
  // Green action (owner's choice, 31 Dec 2026): Load Wallet and Lucky Draw Join now only.
  actionGreen: "#17653D",
  onActionGreen: "#FFFFFF",
  actionSecondaryBg: "#F7EDD6", // champagne
  onActionSecondary: "#38271B",
  actionOutline: "#9C7A32", // Add to Cart outline
  onActionOutline: "#6E4C12",
  actionDisabledBg: "#F7F6F3",
  onActionDisabled: "#8C7D69",
  // Chrome & surfaces
  headerBg: "#38271B",
  headerSoft: "#59402D",
  pageBg: "#FBF7F0",
  appBg: "#f9f5ef", // app page background: very light cream (cream + white); cards stay white
  cardBg: "#FFFFFF",
  // Accent
  accentGold: "#B8860B",
  accentGoldInk: "#76520C",
  accentTint: "#F7EDD6",
  // Text — three levels only
  textTitle: "#30271D",
  textBody: "#5C4A3A",
  textCaption: "#786A58",
  // Status — green only for live / success / positive
  positive: "#15803D",
  positiveTint: "#ECF6EE",
  live: "#15803D",
  negative: "#AF3028",
  negativeTint: "#FDECEA",
  caution: "#855709",
  cautionTint: "#FFF1CE",
  dividerLine: "#EDEBE6",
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
  section: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.2,
    color: colors.text,
  }, // section headings app-wide
  sub: { fontSize: 13, color: colors.textSecondary }, // secondary lines, list meta
  cardTitle: { fontSize: 16, fontWeight: "600", color: colors.text }, // heading inside a card
  hero: { fontSize: 28, fontWeight: "700", color: colors.text },
  heroLarge: { fontSize: 32, fontWeight: "700", color: colors.text },
};

// Spacing — multiples of 4.
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

// Corners: 10 for buttons and inputs, 12 for cards, 16 only for sheets.
export const radius = {
  xs: 6,
  sm: 8,
  md: 10,
  lg: 12,
  xl: 16,
  pill: 999,
  // Design standards: badges 6 · buttons & inputs 10 · cards & banners 12 · sheets & modals 16.
  // Fully round (pill) only for chips, avatars and icon circles.
  badge: 6,
  button: 10,
  input: 10,
  card: 12,
  sheet: 16,
  round: 999,
};

// Two shadow levels only: resting cards, and floating bars / sheets.
export const shadow = {
  card: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  float: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  // Design standards: cards and buttons are flat. Only floating items (tab bar,
  // bottom sheets, toasts) use `float`.
  none: {
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
};

export const layout = {
  gutter: space.lg,
  touchTarget: 48,
  buttonHeight: 46, // every main button
  buttonHeightSm: 40, // secondary / inline buttons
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

// ─── Design standards (approved 31 Dec 2026) ────────────────────────────────
// The single reference for migrated screens. Existing tokens above stay as they
// are until each screen is moved over.

// Typography — 7 sizes only. Bold only for headings, prices and key numbers.
export const font = {
  display: 24,
  section: 18,
  title: 16,
  body: 14,
  label: 13,
  caption: 12,
  micro: 11,
};
export const weight = {
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
};
export const textStyles = {
  display: {
    fontSize: font.display,
    fontWeight: weight.bold,
    color: colors.textTitle,
  }, // big amounts
  section: {
    fontSize: font.section,
    fontWeight: weight.bold,
    color: colors.textTitle,
  }, // section headings
  title: {
    fontSize: font.title,
    fontWeight: weight.semibold,
    color: colors.textTitle,
  }, // screen / card titles
  headline: {
    fontSize: font.body,
    fontWeight: weight.semibold,
    color: colors.textTitle,
  }, // headings inside compact cards / strips
  body: {
    fontSize: font.body,
    fontWeight: weight.regular,
    color: colors.textBody,
  }, // normal text
  label: {
    fontSize: font.label,
    fontWeight: weight.semibold,
    color: colors.textTitle,
  }, // buttons, links, chips, product names
  caption: {
    fontSize: font.caption,
    fontWeight: weight.regular,
    color: colors.textCaption,
  }, // descriptions, meta
  micro: {
    fontSize: font.micro,
    fontWeight: weight.medium,
    color: colors.textCaption,
  }, // badges, timestamps (smallest)
  price: {
    fontSize: font.title,
    fontWeight: weight.bold,
    color: colors.actionPrimary,
  },
};

// Spacing — where each step of the 4-based scale is used.
export const spacing = {
  screen: space.lg, // left / right page padding
  cardPadding: space.md, // inside cards
  betweenCards: space.sm, // gap between cards in a section
  betweenSections: space.lg, // gap between sections
  headingToContent: space.sm, // section heading → its content
};

// Buttons — one component (PgActionButton with `kind`), 3 sizes, 4 styles.
export const button = {
  height: { sm: 34, md: 40, lg: 46 }, // sm: inside cards · md: forms & sheets · lg: main screen action
  paddingX: { sm: space.md, md: space.lg, lg: space.lg },
  fontSize: { sm: font.label, md: font.label, lg: 15 },
  fontWeight: weight.semibold,
  radius: radius.button,
  iconSize: { sm: 14, md: 16, lg: 18 },
  gap: 6,
};

export default {
  colors,
  type,
  space,
  radius,
  shadow,
  layout,
  font,
  weight,
  textStyles,
  spacing,
  button,
};
