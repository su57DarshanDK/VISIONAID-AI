/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#060B14',
        navyCard: '#0E1726',
        navyBorder: '#1E2D45',
      },
    },
  },
  plugins: [],
};
