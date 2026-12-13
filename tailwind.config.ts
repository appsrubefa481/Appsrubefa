import type { Config } from 'tailwindcss';

// Token desain RUBEFA. Nilai warna ada di src/index.css (CSS variables) agar mudah diperbarui.
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Halaman login premium (Tahap 9a): animasi ringan; dipakai dengan motion-safe:
      keyframes: {
        'masuk-pelan': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        'melayang': { '0%, 100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-6px)' } },
        'cahaya': { '0%, 100%': { opacity: '0.55' }, '50%': { opacity: '0.85' } },
      },
      animation: {
        'masuk-pelan': 'masuk-pelan 0.6s ease-out both',
        'melayang': 'melayang 7s ease-in-out infinite',
        'cahaya': 'cahaya 8s ease-in-out infinite',
      },
      colors: {
        primary: { DEFAULT: v('primary'), dark: v('primary-dark'), foreground: v('surface') },
        secondary: { DEFAULT: v('secondary') },
        background: v('background'),
        surface: v('surface'),
        ink: { DEFAULT: v('ink'), muted: v('ink-muted'), soft: v('ink-soft') },
        line: { DEFAULT: v('line'), strong: v('line-strong') },
        lavender: { DEFAULT: v('lavender'), icon: v('lavender-icon') },
        softblue: { DEFAULT: v('softblue'), icon: v('softblue-icon') },
        mint: { DEFAULT: v('mint'), icon: v('mint-icon') },
        peach: { DEFAULT: v('peach'), icon: v('peach-icon') },
        softpink: { DEFAULT: v('softpink'), icon: v('softpink-icon') },
        softyellow: { DEFAULT: v('softyellow'), icon: v('softyellow-icon') },
        success: { DEFAULT: v('success'), bg: v('success-bg') },
        warning: { DEFAULT: v('warning'), bg: v('warning-bg') },
        danger: { DEFAULT: v('danger'), bg: v('danger-bg') },
        info: { DEFAULT: v('info'), bg: v('info-bg') },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      borderRadius: { input: '10px', button: '14px', card: '20px' },
      boxShadow: {
        soft: '0 8px 24px rgba(57, 32, 120, 0.08)',
        float: '0 10px 28px rgba(57, 32, 120, 0.12)',
      },
      screens: { tablet: '768px', desktop: '1200px' },
    },
  },
  plugins: [],
} satisfies Config;
