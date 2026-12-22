// ============================================================================
// Topnet Academy mobile — colors, spacing and type scale
// Same brand as learning.topnet-solutions.com: royal blue, night blue, green.
// ============================================================================
import '@/global.css';

import { Platform } from 'react-native';

export const Brand = {
  blue: '#1B0CB3',
  night: '#0D0670',
  green: '#00B341',
  gold: '#A09060',
  violet: '#7C3AED',
  pink: '#EC4899',
  orange: '#F97316',
} as const;

export const Colors = {
  light: {
    text: '#212529',
    textSecondary: '#6c757d',
    textMuted: '#adb5bd',
    background: '#F5F6FA',
    card: '#ffffff',
    backgroundElement: '#F1F3F9',
    backgroundSelected: '#E4E6F2',
    border: '#E9ECEF',
    tint: Brand.blue,
    danger: '#DC2626',
  },
  dark: {
    text: '#F1F3F9',
    textSecondary: '#A8B0C0',
    textMuted: '#6B7285',
    background: '#0B0A1F',
    card: '#15133A',
    backgroundElement: '#1E1B4B',
    backgroundSelected: '#2A2660',
    border: '#26234F',
    tint: '#B9B3FF',
    danger: '#F87171',
  },
} as const;

export type ThemeColors = (typeof Colors)['light'] | (typeof Colors)['dark'];

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', rounded: 'normal', mono: 'monospace' },
  web: { sans: 'var(--font-display)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

export const MaxContentWidth = 800;
