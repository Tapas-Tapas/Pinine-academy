import animate from 'tailwindcss-animate';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './lib/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      // Type and colour of the Pinene design (Home concept 4).
      fontFamily: {
        sans: ['var(--font-inter-tight)', 'system-ui', 'sans-serif'],
        tight: ['var(--font-inter-tight)', 'system-ui', 'sans-serif'],
        head: ['var(--font-instrument)', 'var(--font-inter-tight)', 'system-ui', 'sans-serif'],
        inter: ['var(--font-inter)', 'var(--font-inter-tight)', 'sans-serif'],
        logo: ['var(--font-outfit)', 'var(--font-instrument)', 'sans-serif'],
        hand: ['var(--font-kalam)', 'cursive'],
        script: ['var(--font-playball)', 'cursive'],
      },
      colors: {
        h5: {
          navy: '#0B1F6B',
          text: '#0B1B5A',
          muted: '#3B4675',
          green: { DEFAULT: '#0A7016', soft: '#CDF3D0', mid: '#8ED7A5' },
          yellow: { DEFAULT: '#FFC61A', soft: '#FFE7A6', ink: '#6B4400' },
          red: { DEFAULT: '#C70A0A', soft: '#FFDADA' },
          blue: { DEFAULT: '#0A3FB0', soft: '#D5E5FF' },
          violet: '#5A2DB5',
          lime: '#7FE05C',
          ice: '#E9EFFD',
          soft: '#F3F6FD',
          edge: '#DDE5F8',
          line: '#CBD9F6',
          foot: '#0A1A55',
        },
        wa: { DEFAULT: '#22A350', dark: '#1B8A43', soft: '#DCF8C6' },
      },
      boxShadow: {
        book: '0 18px 30px -14px rgba(11,27,90,.45), 0 4px 10px -4px rgba(11,27,90,.2)',
        pop: '0 24px 60px -20px rgba(11,27,90,.35)',
      },
      keyframes: {
        'set-in': {
          from: { transform: 'translateX(-70px)', opacity: '0' },
        },
        pulse2: { '0%,100%': { opacity: '1' }, '50%': { opacity: '.35' } },
      },
      // Fast start, gentle settle: used for entrance reveals.
      transitionTimingFunction: { 'out-soft': 'cubic-bezier(.2,.8,.2,1)' },
      animation: {
        'set-in': 'set-in .42s cubic-bezier(.2,.8,.3,1) both',
        blink: 'pulse2 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [animate],
};
