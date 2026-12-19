import animate from 'tailwindcss-animate';

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './lib/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    container: { center: true, padding: '1.25rem', screens: { '2xl': '1140px' } },
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-outfit)', 'var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Pinene brand tokens, taken from the logo (public/brand): green #02834B and blue #2E338F.
        // The site green is a shade darker than the logo green so small text stays readable (4.9:1 on paper).
        // `teal` is the main action colour (now the logo green); `ink` is a deep version of the logo blue.
        ink: { DEFAULT: '#161A47', 2: '#20255E', 3: '#2A3074' },
        teal: { DEFAULT: '#017A45', dark: '#016A3C', soft: '#E3F3EA', mid: '#A6DABE' },
        brand: { blue: '#2E338F', 'blue-soft': '#E9EAF6', light: '#4DD08C', 'light-2': '#8EE6B5' },
        mustard: { DEFAULT: '#F2B33D', soft: '#FDF1D8', dark: '#9A6A0C' },
        paper: { DEFAULT: '#F4F4F1', 2: '#ECECE7' },
        line: '#E5E5E0',
        slate: { DEFAULT: '#5B6472', light: '#8A929E' },
        beige: '#E8E2D4',
        live: { DEFAULT: '#C8281E', soft: '#FBE9E7' },
        wa: { DEFAULT: '#22A350', dark: '#1B8A43', soft: '#DCF8C6' },
        ok: '#16A34A',
        bad: '#DC2626',
        mark: '#7C5CE6',

        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
        popover: { DEFAULT: 'hsl(var(--popover))', foreground: 'hsl(var(--popover-foreground))' },
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      boxShadow: {
        book: '0 18px 30px -14px rgba(22,26,71,.45), 0 4px 10px -4px rgba(22,26,71,.2)',
        card: '0 1px 2px rgba(22,26,71,.04)',
        pop: '0 24px 60px -20px rgba(22,26,71,.35)',
      },
      keyframes: {
        'book-rise': {
          from: { transform: 'translateY(28px) rotate(var(--tilt, 0deg))', opacity: '0' },
          to: { transform: 'translateY(0) rotate(var(--tilt, 0deg))', opacity: '1' },
        },
        pulse2: { '0%,100%': { opacity: '1' }, '50%': { opacity: '.35' } },
      },
      // Fast start, gentle settle: used for entrance reveals.
      transitionTimingFunction: { 'out-soft': 'cubic-bezier(.2,.8,.2,1)' },
      animation: {
        'book-rise': 'book-rise .7s cubic-bezier(.2,.8,.2,1) both',
        blink: 'pulse2 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [animate],
};
