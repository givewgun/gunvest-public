/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0a0e1a',
        card: '#111827',
        card2: '#1a2235',
        border: '#1e2d45',
        accent: '#3b82f6',
      },
    },
  },
  plugins: [],
};
