import * as pgTheme from "../theme";


export const PG_COLORS = {
  // Brand
  gold:        pgTheme.colors.primary,
  goldLight:   pgTheme.colors.primaryTint,
  goldDark:    pgTheme.colors.primary,
  goldBg:      pgTheme.colors.primaryTint,

  // Grays
  darkGray:    pgTheme.colors.text,
  medGray:     pgTheme.colors.textMuted,
  lightGray:   pgTheme.colors.textDisabled,

  // Backgrounds
  background:  pgTheme.colors.bgSubtle,
  surface:     pgTheme.colors.bg,
  border:      pgTheme.colors.border,

  // Status
  success:     pgTheme.colors.success,
  successBg:   pgTheme.colors.successTint,
  error:       pgTheme.colors.danger,
  errorBg:     pgTheme.colors.dangerTint,
  warning:     pgTheme.colors.warning,
  warningBg:   pgTheme.colors.warningTint,
};

export const PG_HOME_THEME = {
  top:    [pgTheme.colors.chromeDeep, pgTheme.colors.chrome],
  search: [pgTheme.colors.chrome, pgTheme.colors.chrome],
  band:   [pgTheme.colors.chrome, pgTheme.colors.chromeSoft],
  accent: pgTheme.colors.primary,
  tint:   pgTheme.colors.primaryTint,
};

export const PG_HEADER_GRADIENT = [pgTheme.colors.chromeDeep, pgTheme.colors.chrome];
