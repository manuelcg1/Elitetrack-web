export const COMPACT_DESKTOP_DRAWER_WIDTH = 280;
export const COMPACT_MENU_HORIZONTAL_PADDING = 18;
export const COMPACT_MENU_ICON_MIN_WIDTH = 36;

// Paneles flotantes (barras laterales y contenido): separación, esquinas y sombra.
export const FLOAT_GAP = 12;
export const FLOAT_RADIUS = 18;
export const floatingSurface = (theme) => ({
  borderRadius: FLOAT_RADIUS,
  border: `1px solid ${theme.palette.divider}`,
  boxShadow:
    theme.palette.mode === 'dark'
      ? '0 1px 2px rgba(0, 0, 0, 0.4), 0 12px 32px -6px rgba(0, 0, 0, 0.55)'
      : '0 1px 2px rgba(15, 23, 42, 0.05), 0 10px 30px -6px rgba(15, 23, 42, 0.1)',
});
export const floatingBackdrop = (theme) => (theme.palette.mode === 'dark' ? '#070D18' : '#E9EDF2');
