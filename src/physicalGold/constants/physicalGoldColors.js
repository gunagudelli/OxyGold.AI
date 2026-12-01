import { colors as themeColors } from "../theme";

export const PG_COLORS = {
  // Brand
  gold:        themeColors.primary,
  goldLight:   themeColors.primaryTint,
  goldDark:    themeColors.primary,
  goldBg:      themeColors.primaryTint,

  // Grays
  darkGray:    themeColors.text,
  medGray:     '#7C706A',
  lightGray:   '#9E9E9E',

  // Backgrounds
  background:  themeColors.bgSubtle,
  surface:     '#FFFFFF',
  border:      themeColors.border,

  // Status
  success:     '#1F8A4C',
  successBg:   '#EAF8F1',
  error:       themeColors.danger,
  errorBg:     '#FDECEA',
  warning:     '#F59E0B',
  warningBg:   '#FFF8E6',
};

export const PG_HOME_THEME = {
  top:    [themeColors.chromeDeep, themeColors.chrome],
  search: [themeColors.chrome, themeColors.chrome],
  band:   [themeColors.chrome, themeColors.chromeSoft],
  accent: themeColors.primary,
  tint:   themeColors.primaryTint,
};

export const PG_HEADER_GRADIENT = [themeColors.chromeDeep, themeColors.chrome];
