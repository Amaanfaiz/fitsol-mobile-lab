/**
 * Design tokens, the same values as the web lab (fitsol-web-lab/src/app/globals.css) so the
 * brand looks the same on mobile and desktop. Contrast ratios were checked there.
 */
export const colors = {
  brand50: "#effcf9",
  brand100: "#c8f3ea",
  brand600: "#0b7f6f", // buttons, links: 4.9:1 on white
  brand700: "#0a665a", // pressed
  surface: "#ffffff",
  canvas: "#f6f7f9",
  border: "#dde1e7", // decorative only
  borderStrong: "#767f8e", // control outlines: 4.0:1 on white (needs 3:1)
  ink: "#16191f",
  inkMuted: "#5a6270",
  danger50: "#fdf0f0",
  danger600: "#c62828",
  success50: "#edf9f0",
  success700: "#1d6b34",
} as const;

export const radius = { sm: 6, md: 10, lg: 16 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Minimum touch target (WCAG 2.5.8 asks for 24; platforms recommend 44–48). */
export const TOUCH = 48;

export const type = {
  title: { fontSize: 24, fontWeight: "700", color: colors.ink },
  heading: { fontSize: 18, fontWeight: "600", color: colors.ink },
  body: { fontSize: 16, color: colors.ink },
  small: { fontSize: 14, color: colors.inkMuted },
  label: { fontSize: 15, fontWeight: "600", color: colors.ink },
} as const;
