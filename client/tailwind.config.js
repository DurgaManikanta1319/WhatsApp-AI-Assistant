/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif']
      },
      colors: {
        night: '#080b12',
        panel: 'rgba(15, 23, 42, 0.68)'
      },
      boxShadow: {
        glow: '0 0 28px rgba(45, 212, 191, 0.18)',
        magenta: '0 0 28px rgba(217, 70, 239, 0.16)'
      }
    }
  },
  plugins: []
};
