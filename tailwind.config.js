/** @type {import('tailwindcss').Config} */
module.exports = {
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
        // Pinene brand tokens (sampled from the redesign PDF)
        ink: { DEFAULT: '#0F1B2D', 2: '#1B2A3F', 3: '#24344B' },
        teal: { DEFAULT: '#0E7466', dark: '#0A5D52', soft: '#E2F1EE', mid: '#A9D8CF' },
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
        book: '0 18px 30px -14px rgba(15,27,45,.45), 0 4px 10px -4px rgba(15,27,45,.2)',
        card: '0 1px 2px rgba(15,27,45,.04)',
        pop: '0 24px 60px -20px rgba(15,27,45,.35)',
      },
      keyframes: {
        'accordion-down': { from: { height: '0' }, to: { height: 'var(--radix-accordion-content-height)' } },
        'accordion-up': { from: { height: 'var(--radix-accordion-content-height)' }, to: { height: '0' } },
        'book-rise': {
          from: { transform: 'translateY(28px) rotate(var(--tilt, 0deg))', opacity: '0' },
          to: { transform: 'translateY(0) rotate(var(--tilt, 0deg))', opacity: '1' },
        },
        pulse2: { '0%,100%': { opacity: '1' }, '50%': { opacity: '.35' } },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'book-rise': 'book-rise .7s cubic-bezier(.2,.8,.2,1) both',
        blink: 'pulse2 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
