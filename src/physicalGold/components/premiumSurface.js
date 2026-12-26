import { colors, radius, shadow } from "../theme";

// The standard card: white, hairline warm border, 12dp corners, resting shadow.
export const premiumSurface = {
  backgroundColor: colors.bg,
  borderRadius: radius.lg,
  borderWidth: 1,
  borderColor: colors.cardBorder,
  ...shadow.card,
};
